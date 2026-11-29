$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../../..')).Path
$app = Join-Path $repo 'app'
$runtime = New-Item -ItemType Directory -Path (Join-Path $PSScriptRoot ('runtime-widgets-' + [guid]::NewGuid()))
$log = Join-Path $PSScriptRoot 'widgets-targeted.log'
$pattern = 'AC-06 unions|AC-07 the list|map skips later|map combines demo|AC-08 opens an ID'
$arguments = @('--suppress-analytics', '--no-version-check', 'test', '--no-pub', '--concurrency=1', '--reporter', 'expanded', '--name', $pattern, 'test/thang_rot_flow_test.dart')
$env:CI = 'true'
$env:FLUTTER_SUPPRESS_ANALYTICS = 'true'
$env:TEMP = $runtime.FullName
$env:TMP = $runtime.FullName
try {
    foreach ($name in 'lib', 'test', 'assets', 'pubspec.yaml', 'pubspec.lock') {
        Copy-Item -LiteralPath (Join-Path $app $name) -Destination $runtime.FullName -Recurse
    }
    $dartTool = New-Item -ItemType Directory -Path (Join-Path $runtime.FullName '.dart_tool')
    Copy-Item -LiteralPath (Join-Path $app '.dart_tool/package_graph.json') -Destination $dartTool.FullName
    $originalConfig = Join-Path $app '.dart_tool/package_config.json'
    $config = Get-Content -LiteralPath $originalConfig -Raw | ConvertFrom-Json -AsHashtable
    foreach ($package in $config.packages) {
        if ($package.name -ne 'money_anywhere') {
            $package.rootUri = [uri]::new([uri]::new($originalConfig), $package.rootUri).AbsoluteUri
        }
    }
    $config | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $dartTool.FullName 'package_config.json') -Encoding utf8
    '$ flutter ' + (($arguments | ForEach-Object { if ($_ -match ' ') { "'$_'" } else { $_ } }) -join ' ') | Set-Content -LiteralPath $log -Encoding utf8
    Push-Location -LiteralPath $runtime.FullName
    try {
        & flutter @arguments 2>&1 | Tee-Object -FilePath $log -Append
        $exitCode = $LASTEXITCODE
        "Process exit code $exitCode" | Add-Content -LiteralPath $log -Encoding utf8
    } finally {
        Pop-Location
    }
} finally {
    $resolved = (Resolve-Path -LiteralPath $runtime.FullName).Path
    if ((Split-Path -Parent $resolved) -ne $PSScriptRoot -or (Split-Path -Leaf $resolved) -notlike 'runtime-widgets-*') {
        throw 'T03 temp path escaped the output directory.'
    }
    Remove-Item -LiteralPath $resolved -Recurse -Force
}
exit $exitCode
