param(
    [Parameter(Mandatory)]
    [ValidateSet('Install', 'Uninstall', 'Restart')]
    [string]$Action
)

$ErrorActionPreference = 'Stop'
$serviceName = 'MoneyAnywhereMockApi'
$ruleName = 'MoneyAnywhereMockApi-TCP-8080'
$port = 8080
$subnets = @('192.168.2.0/24', '172.17.11.0/24')
$repo = Split-Path -Parent $PSScriptRoot
$contracts = Join-Path $repo 'contracts'
$dataDir = Join-Path $contracts '.data'
$logDir = Join-Path $dataDir 'service-logs'
$serviceDir = Join-Path $env:ProgramData $serviceName
$wrapper = Join-Path $serviceDir 'MoneyAnywhereMockApi.exe'
$config = [IO.Path]::ChangeExtension($wrapper, '.xml')

function Invoke-Native {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Executable failed with exit code $LASTEXITCODE."
    }
}

function Wait-MockApiReady {
    # Check that the listener belongs to a child of this service wrapper.
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        $running = Get-CimInstance Win32_Service -Filter "Name='$serviceName'"
        if ($running.State -ne 'Running') { break }
        $listeners = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
        $children = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($running.ProcessId)"
        if ($listeners | Where-Object { $_.OwningProcess -in $children.ProcessId }) {
            try {
                $response = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$port/v1/health" -TimeoutSec 2
                if ($response.StatusCode -eq 200) { return }
            } catch {
                # The API may still be starting.
            }
        }
        Start-Sleep -Seconds 1
    }
    throw "The service did not respond on port $port. Check $logDir."
}

try {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Open Command Prompt as Administrator and run the batch file again.'
    }

    $registered = Get-CimInstance Win32_Service -Filter "Name='$serviceName'"
    if ($registered -and $registered.PathName.Trim('"') -ne $wrapper) {
        throw "The service name $serviceName is already used by another executable."
    }

    if ($Action -eq 'Restart') {
        if (-not $registered) {
            throw "$serviceName is not installed. Run install-service.bat first."
        }
        Restart-Service -Name $serviceName
        Wait-MockApiReady
        Write-Host "$serviceName is running. GET /v1/health returned HTTP 200 on TCP $port."
        exit 0
    }

    $rule = Get-NetFirewallRule -PolicyStore PersistentStore -Name $ruleName -ErrorAction SilentlyContinue
    if ($Action -eq 'Uninstall') {
        if ($rule) {
            $rule | Remove-NetFirewallRule
        }
        if ($registered) {
            $service = Get-Service -Name $serviceName
            Stop-Service -InputObject $service
            $service.WaitForStatus('Stopped', [TimeSpan]::FromSeconds(30))
            $service.Dispose()
            Invoke-Native sc.exe @('delete', $serviceName)
        }
        Write-Host "$serviceName removed. Server data and logs were retained."
        exit 0
    }

    $node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
    Invoke-Native $node @('--env-file-if-exists=__money_anywhere_probe__.env', '-e', "require('node:sqlite')")
    if (-not (Test-Path -LiteralPath (Join-Path $contracts 'mock-server.js') -PathType Leaf)) {
        throw 'contracts\mock-server.js was not found.'
    }

    if ($registered -and ([xml](Get-Content -LiteralPath $config -Raw)).service.workingdirectory -ne $contracts) {
        throw 'The service points to another checkout. Uninstall it before installing from this checkout.'
    }

    New-Item -ItemType Directory -Path $serviceDir -Force | Out-Null
    New-Item -ItemType Directory -Path $dataDir, $logDir -Force | Out-Null
    Invoke-Native icacls.exe @($dataDir, '/grant', '*S-1-5-19:(OI)(CI)M')

    if (-not (Test-Path -LiteralPath $wrapper -PathType Leaf)) {
        $architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
        $asset = switch ($architecture) {
            'AMD64' { 'WinSW-x64.exe' }
            'ARM64' { 'WinSW-x64.exe' } # Uses x64 emulation on Windows 11 ARM.
            'x86'   { 'WinSW-x86.exe' }
            default { throw "Unsupported architecture: $architecture" }
        }
        $download = "$wrapper.download"
        try {
            Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/winsw/winsw/releases/download/v2.12.0/$asset" -OutFile $download
            Move-Item -LiteralPath $download -Destination $wrapper -Force
        } finally {
            if (Test-Path -LiteralPath $download) { Remove-Item -LiteralPath $download }
        }
    }

    $nodeXml = [Security.SecurityElement]::Escape($node)
    $contractsXml = [Security.SecurityElement]::Escape($contracts)
    $logsXml = [Security.SecurityElement]::Escape($logDir)
    $configText = @"
<service>
  <id>$serviceName</id>
  <name>Money Anywhere Mock API</name>
  <description>Money Anywhere mock API on TCP $port</description>
  <executable>$nodeXml</executable>
  <arguments>--env-file-if-exists=../.env mock-server.js</arguments>
  <workingdirectory>$contractsXml</workingdirectory>
  <env name="PORT" value="$port"/>
  <startmode>Automatic</startmode>
  <serviceaccount><domain>NT AUTHORITY</domain><user>LocalService</user></serviceaccount>
  <logpath>$logsXml</logpath>
  <log mode="roll"/>
</service>
"@

    if ($registered -and $registered.State -ne 'Stopped') {
        Stop-Service -Name $serviceName
    }
    Set-Content -LiteralPath $config -Value $configText -Encoding UTF8
    if (-not $registered) {
        Invoke-Native $wrapper @('install')
    }
    Set-Service -Name $serviceName -StartupType Automatic
    Invoke-Native sc.exe @('failure', $serviceName, 'reset=', '86400', 'actions=', 'restart/5000/restart/15000/restart/30000')
    Invoke-Native sc.exe @('failureflag', $serviceName, '1')
    Start-Service -Name $serviceName
    Wait-MockApiReady

    $ruleOptions = @{
        PolicyStore = 'PersistentStore'
        Name = $ruleName
        Direction = 'Inbound'
        Action = 'Allow'
        Enabled = 'True'
        Profile = 'Any'
        Protocol = 'TCP'
        LocalPort = $port
        RemoteAddress = $subnets
        Program = $node
    }
    if ($rule) {
        Set-NetFirewallRule @ruleOptions | Out-Null
    } else {
        New-NetFirewallRule @ruleOptions -DisplayName 'Money Anywhere Mock API (LAN)' | Out-Null
    }

    Write-Host "Service running on TCP $port. LAN ranges: $($subnets -join ', ')."
    Write-Host "Logs: $logDir"
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
