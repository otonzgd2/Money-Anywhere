param([string]$Work = "D:/ma-t05-ime-$PID")
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$tools = 'D:/Android/Sdk/build-tools/36.0.0'
$platform = 'D:/Android/Sdk/platforms/android-36/android.jar'
$java = Join-Path $env:JAVA_HOME 'bin'
if (Test-Path -LiteralPath $Work) { throw 'Use a fresh scratch directory' }
$Work = (New-Item -ItemType Directory -Path $Work).FullName
New-Item -ItemType Directory -Path "$Work/classes", "$Work/dex" | Out-Null
& "$tools/aapt2.exe" compile --dir "$PSScriptRoot/res" -o "$Work/resources.zip"
& "$tools/aapt2.exe" link -I $platform --manifest "$PSScriptRoot/AndroidManifest.xml" -o "$Work/unsigned.apk" "$Work/resources.zip"
& "$java/javac.exe" -encoding UTF-8 --release 17 -cp $platform -d "$Work/classes" "$PSScriptRoot/InputService.java"
& "$java/jar.exe" cf "$Work/classes.jar" -C "$Work/classes" .
& "$tools/d8.bat" --min-api 33 --lib $platform --output "$Work/dex" "$Work/classes.jar"
Push-Location "$Work/dex"
try { & "$tools/aapt.exe" add "$Work/unsigned.apk" classes.dex | Out-Null } finally { Pop-Location }
& "$tools/zipalign.exe" -f 4 "$Work/unsigned.apk" "$Work/aligned.apk"
& "$java/keytool.exe" -genkeypair -keystore "$Work/qa.keystore" -storepass android -keypass android -alias qa -keyalg RSA -keysize 2048 -validity 2 -dname 'CN=Disposable T05 Keyboard' 2>$null
& "$tools/apksigner.bat" sign --ks "$Work/qa.keystore" --ks-pass pass:android --out "$Work/qa-ime.apk" "$Work/aligned.apk"
$Work + '/qa-ime.apk'
