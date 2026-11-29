$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../../..')).Path
$scratch = Join-Path $PSScriptRoot ('widget-tmp-' + [guid]::NewGuid().ToString('N'))
$app = Join-Path $root 'app'
$log = Join-Path $PSScriptRoot 'evidence/flutter-widgets.log'
$utf8 = [System.Text.UTF8Encoding]::new($false)
$tests = @('test/chat_opportunity_links_test.dart', 'test/thang_rot_guard_handoff_test.dart')
$command = "flutter test --no-pub --reporter expanded $($tests -join ' ')"
New-Item -ItemType Directory -Path (Join-Path $scratch '.dart_tool') -Force | Out-Null
try {
  foreach ($entry in @('lib', 'test', 'assets', 'pubspec.yaml', 'pubspec.lock', 'analysis_options.yaml')) {
    Copy-Item -LiteralPath (Join-Path $app $entry) -Destination $scratch -Recurse
  }
  foreach ($entry in @('package_config.json', 'package_graph.json', 'version')) {
    $source = Join-Path $app ".dart_tool/$entry"
    if (Test-Path -LiteralPath $source) { Copy-Item -LiteralPath $source -Destination (Join-Path $scratch '.dart_tool') }
  }
  $env:CI = 'true'
  $env:FLUTTER_SUPPRESS_ANALYTICS = 'true'
  $env:DART_SUPPRESS_ANALYTICS = 'true'
  $env:TEMP = $scratch
  $env:TMP = $scratch
  Push-Location -LiteralPath $scratch
  try {
    $version = @(& flutter --version 2>&1 | ForEach-Object { $_.ToString() })
    $lines = @(& flutter test --no-pub --reporter expanded @tests 2>&1 | ForEach-Object { $_.ToString() })
    $exitCode = $LASTEXITCODE
    [IO.File]::WriteAllLines($log, [string[]](@("command: $command", "exit code: $exitCode") + $version + @('') + $lines), $utf8)
    $lines | Select-Object -Last 8
  } finally {
    Pop-Location
  }
} finally {
  $owned = (Resolve-Path -LiteralPath $scratch).Path
  $target = (Resolve-Path -LiteralPath $PSScriptRoot).Path
  if ((Split-Path -Parent $owned) -eq $target -and (Split-Path -Leaf $owned) -like 'widget-tmp-*') {
    Remove-Item -LiteralPath $owned -Recurse -Force
  }
}
exit $exitCode
