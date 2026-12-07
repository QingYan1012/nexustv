$ErrorActionPreference = "Stop"
$env:NO_PROXY = "*"
$env:http_proxy = ""
$env:https_proxy = ""
$env:HTTP_PROXY = ""
$env:HTTPS_PROXY = ""

$sdk = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\Lib" -Directory | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty Name
$msvc = Get-ChildItem "C:\Program Files\Microsoft Visual Studio\18\Community\VC\Tools\MSVC" -Directory | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
$ndk = Get-ChildItem "$env:LOCALAPPDATA\Android\Sdk\ndk" -Directory | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName

$env:JAVA_HOME = "C:\Program Files\Android\openjdk\jdk-21.0.8"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:NDK_HOME = $ndk
if (Test-Path "W:\streamtv\.gradle-user-home") { $env:GRADLE_USER_HOME = "W:\streamtv\.gradle-user-home" }
$env:PATH = "$msvc\bin\Hostx64\x64;C:\Program Files (x86)\Windows Kits\10\bin\$sdk\x64;$env:JAVA_HOME\bin;$env:USERPROFILE\.cargo\bin;$env:PATH"
$env:LIB = "$msvc\lib\x64;C:\Program Files (x86)\Windows Kits\10\Lib\$sdk\ucrt\x64;C:\Program Files (x86)\Windows Kits\10\Lib\$sdk\um\x64"
$env:INCLUDE = "$msvc\include;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\ucrt;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\um;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\shared"

Set-Location "$PSScriptRoot\.."
npx tauri android build --apk --target aarch64 armv7 x86_64 --ci
if ($LASTEXITCODE -ne 0) { throw "tauri android build failed with exit code $LASTEXITCODE" }

$zipalign = Get-ChildItem "$env:LOCALAPPDATA\Android\Sdk\build-tools" -Recurse -Filter "zipalign.exe" | Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
$apksigner = Get-ChildItem "$env:LOCALAPPDATA\Android\Sdk\build-tools" -Recurse -Filter "apksigner.bat" | Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
$ks = "$env:USERPROFILE\.android\debug.keystore"
if (-not (Test-Path $ks)) {
  New-Item -ItemType Directory -Force -Path (Split-Path $ks) | Out-Null
  & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -keystore $ks -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
}

$unsigned = "src-tauri\gen\android\app\build\outputs\apk\universal\release\app-universal-release-unsigned.apk"
$aligned = "src-tauri\gen\android\app\build\outputs\apk\universal\release\app-universal-release-aligned.apk"
$signed = "src-tauri\gen\android\app\build\outputs\apk\universal\release\nexustv-universal-signed.apk"

if ((Test-Path $unsigned) -and $zipalign -and $apksigner) {
  & $zipalign -P 16 -f 4 $unsigned $aligned
  & $apksigner sign --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --ks $ks --ks-key-alias androiddebugkey --ks-pass pass:android --key-pass pass:android --out $signed $aligned
  & $apksigner verify --verbose $signed
  if (Test-Path $aligned) { Remove-Item -Force $aligned }
  Write-Host "Signed Universal APK ready: $signed"
}
