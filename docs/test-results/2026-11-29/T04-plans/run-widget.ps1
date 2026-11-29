$ErrorActionPreference = 'Stop'
$app = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../../app'))
$flutter = (Get-Command flutter).Source
$scratch = Join-Path $PSScriptRoot ('.t04-widget-' + [Guid]::NewGuid().ToString('N'))
$originalLog = Join-Path $PSScriptRoot 'widget-existing.log'
$unavailableLog = Join-Path $PSScriptRoot 'widget-unavailable.log'
$goalLog = Join-Path $PSScriptRoot 'widget-goal.log'
$originalArgs = @('--no-version-check', 'test', '--no-pub', '--reporter', 'expanded', 'test/chat_opportunity_links_test.dart', 'test/task_contact_test.dart', 'test/plan_info_test.dart')
$variantArgs = @('--no-version-check', 'test', '--no-pub', '--reporter', 'expanded', '--plain-name', 'disables an unavailable source', 'test/t04_unavailable_source_test.dart')
$goalArgs = @('--no-version-check', 'test', '--no-pub', '--reporter', 'expanded', 'test/goal_widget_test.dart')
$utf8 = [Text.UTF8Encoding]::new($false)
$codes = @()

function Invoke-WidgetTests($testArgs, $log) {
    Set-Content -Encoding UTF8 -LiteralPath $log -Value ('Command: flutter ' + ($testArgs -join ' '))
    $ErrorActionPreference = 'Continue'
    & $flutter @testArgs 2>&1 | ForEach-Object {
        $line = $_.ToString()
        Add-Content -Encoding UTF8 -LiteralPath $log -Value $line
        Write-Host $line
    }
    $code = $LASTEXITCODE
    Add-Content -Encoding UTF8 -LiteralPath $log -Value "Exit code: $code"
    return $code
}

try {
    New-Item -ItemType Directory -Path $scratch | Out-Null
    New-Item -ItemType Directory -Path (Join-Path $scratch 'test'), (Join-Path $scratch '.dart_tool') | Out-Null
    foreach ($dir in @('lib', 'assets')) {
        Copy-Item -LiteralPath (Join-Path $app $dir) -Destination $scratch -Recurse
    }
    foreach ($file in @('pubspec.yaml', 'pubspec.lock', '.dart_tool/package_config.json', '.dart_tool/package_graph.json')) {
        Copy-Item -LiteralPath (Join-Path $app $file) -Destination (Join-Path $scratch $file)
    }
    foreach ($file in @('chat_opportunity_links_test.dart', 'task_contact_test.dart', 'plan_info_test.dart')) {
        Copy-Item -LiteralPath (Join-Path $app "test/$file") -Destination (Join-Path $scratch "test/$file")
    }

    # Change just the generated QA test, keeping the application and checked-in tests byte-for-byte.
    $variant = [IO.File]::ReadAllText((Join-Path $scratch 'test/chat_opportunity_links_test.dart'), $utf8)
    $source = "'sourceUrl': 'javascript:blocked',"
    $sourceButton = "    expect(find.text('ดูต้นทาง'), findsOneWidget);"
    foreach ($anchor in @($source, $sourceButton)) {
        if ([regex]::Matches($variant, [regex]::Escape($anchor)).Count -ne 1) { throw "Unexpected widget test fixture: $anchor" }
    }
    $variant = $variant.Replace('opens the source and detail from the matching result', 'disables an unavailable source')
    $variant = $variant.Replace($source, "'sourceUrl': 'https://example.invalid/unavailable',`n          'sourceStatus': 'unavailable',")
    $variant = $variant.Replace($sourceButton, $sourceButton + "`n    expect(tester.widget<TextButton>(find.widgetWithText(TextButton, 'ต้นทางยังเปิดไม่ได้')).onPressed, isNull);")
    [IO.File]::WriteAllText((Join-Path $scratch 'test/t04_unavailable_source_test.dart'), $variant, $utf8)

    $goalCapture = Get-Content -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'http-goal.jsonl') | ForEach-Object {
        ConvertFrom-Json -InputObject $_
    } | Where-Object { $_.case -eq 'T04-14 structured goal' -and $_.status -eq 200 }
    if (@($goalCapture).Count -ne 1) { throw 'Run the T04 HTTP suite before the widgets to capture the goal fixture.' }
    [IO.File]::WriteAllText((Join-Path $scratch 't04-goal-5000.json'), (ConvertTo-Json -InputObject $goalCapture.body -Depth 15), $utf8)
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'goal_widget_test.dart') -Destination (Join-Path $scratch 'test/goal_widget_test.dart')

    $env:FLUTTER_SUPPRESS_ANALYTICS = 'true'
    $env:CI = 'true'
    Push-Location -LiteralPath $scratch
    try {
        $codes += Invoke-WidgetTests $originalArgs $originalLog
        $codes += Invoke-WidgetTests $variantArgs $unavailableLog
        $codes += Invoke-WidgetTests $goalArgs $goalLog
    }
    finally { Pop-Location }
}
finally {
    if (Test-Path -LiteralPath $scratch) {
        $resolved = (Resolve-Path -LiteralPath $scratch).Path
        $parent = (Resolve-Path -LiteralPath $PSScriptRoot).Path
        if ((Split-Path -Parent $resolved) -ne $parent -or (Split-Path -Leaf $resolved) -notmatch '^\.t04-widget-[0-9a-f]{32}$') {
            throw "Invalid temporary path: $resolved"
        }
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}

if ($codes.Where({ $_ -ne 0 }).Count -gt 0) { exit 1 }
exit 0
