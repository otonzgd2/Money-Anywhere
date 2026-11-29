param([int]$Port = 18763, [string]$Work = "D:/ma-dev1129-$PID")

$ErrorActionPreference = 'Stop'
$qa = Join-Path (Split-Path $PSScriptRoot) 'T05-android'
$evidence = Join-Path $PSScriptRoot 'evidence/android-build'
$apk = Join-Path $Work 'app-dev1129.apk'
$template = Get-Content -Raw (Join-Path $qa 'build-test.ps1')
$build = $template.Replace('.qa_t05', '.qa_dev1129').Replace('$PSScriptRoot', "'$qa'")
$build = $build.Replace('ls-files app', 'ls-files --cached --others --exclude-standard app')
& ([ScriptBlock]::Create($build)) -Port $Port -Work $Work -EvidenceDir $evidence -ApkOutput $apk
