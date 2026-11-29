param(
    [ValidateRange(1024, 65535)][int]$Port = 18755,
    [string]$Work = "D:/ma-t05-$PID",
    [string]$EvidenceDir = (Join-Path $PSScriptRoot 'evidence'),
    [string]$ApkOutput = (Join-Path $PSScriptRoot 'apk/app-debug.apk')
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../../../..')).Path
$evidence = (New-Item -ItemType Directory -Force $EvidenceDir).FullName
$flutter = (Get-Command flutter.bat).Source
if (Test-Path -LiteralPath $Work) { throw "Use a new scratch directory: $Work" }
$Work = (New-Item -ItemType Directory -Path $Work).FullName
$statusLog = Join-Path $evidence 'build-commands.txt'
$env:CI = 'true'
$env:FLUTTER_SUPPRESS_ANALYTICS = 'true'
@("Scratch: $Work", "Started: $([DateTimeOffset]::Now.ToOffset([timespan]::FromHours(7)).ToString('o'))", "HEAD: $(git -C $repo rev-parse HEAD)", (git -C $repo status --short --untracked-files=no)) | Set-Content -Encoding utf8 $statusLog

$tracked = git -C $repo -c core.quotepath=false ls-files app
foreach ($file in $tracked) {
    $destination = Join-Path $Work $file
    New-Item -ItemType Directory -Force (Split-Path $destination) | Out-Null
    Copy-Item -LiteralPath (Join-Path $repo $file) -Destination $destination
}
$tracked | ForEach-Object { "$( (Get-FileHash -LiteralPath (Join-Path $Work $_) -Algorithm SHA256).Hash )  $_" } | Set-Content -Encoding utf8 (Join-Path $evidence 'app-working-tree.sha256')
foreach ($file in @('gradlew', 'gradlew.bat', 'gradle/wrapper/gradle-wrapper.jar')) {
    Copy-Item -LiteralPath (Join-Path $repo "app/android/$file") -Destination (Join-Path $Work "app/android/$file")
}

function Run-Flutter([string]$Log, [string[]]$Arguments) {
    "flutter $($Arguments -join ' ')" | Add-Content -Encoding utf8 $statusLog
    $ErrorActionPreference = 'Continue'
    & $flutter @Arguments *> (Join-Path $evidence "$Log.log")
    $exit = $LASTEXITCODE
    "exit=$exit" | Add-Content -Encoding utf8 $statusLog
    return $exit
}

Push-Location (Join-Path $Work 'app')
try {
    $null = Run-Flutter 'flutter-version' @('--version')
    $null = Run-Flutter 'flutter-doctor' @('doctor', '-v')
    if ((Run-Flutter 'flutter-pub-get' @('pub', 'get', '--offline')) -ne 0) {
        if ((Run-Flutter 'flutter-pub-get-online' @('pub', 'get')) -ne 0) { throw 'pub get failed' }
    }
    $null = Run-Flutter 'flutter-test' @('test', '--no-pub', '--reporter', 'expanded')
    $null = Run-Flutter 'flutter-analyze' @('analyze', '--no-pub')

    # The copy gets a separate package identity so install never upgrades the owner app.
    $gradle = 'android/app/build.gradle.kts'
    $buildConfig = Get-Content -Raw -LiteralPath $gradle
    $qaConfig = $buildConfig.Replace('    buildTypes {', "    buildTypes {`n        debug { applicationIdSuffix = `".qa_t05`" }")
    if ($qaConfig -eq $buildConfig) { throw 'Could not add the QA package suffix' }
    Set-Content -Encoding utf8 -NoNewline -LiteralPath $gradle -Value $qaConfig
    'QA-only staged delta: debug { applicationIdSuffix = ".qa_t05" }' | Add-Content -Encoding utf8 $statusLog
    if ((Run-Flutter 'flutter-build' @('build', 'apk', '--debug', '--no-pub', "--dart-define=API_BASE_URL=http://127.0.0.1:$Port", "--dart-define=WIFI_API_BASE_URL=http://127.0.0.1:$Port")) -ne 0) { throw 'APK build failed' }
    New-Item -ItemType Directory -Force (Split-Path $ApkOutput) | Out-Null
    $apk = $ApkOutput
    Copy-Item -LiteralPath 'build/app/outputs/flutter-apk/app-debug.apk' -Destination $apk
    @("APK: $apk", "SHA256: $((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash)", "Bytes: $((Get-Item -LiteralPath $apk).Length)") | Set-Content -Encoding utf8 (Join-Path $evidence 'apk.txt')
} finally {
    Pop-Location
}
