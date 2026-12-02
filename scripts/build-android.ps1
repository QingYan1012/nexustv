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
$env:GRADLE_USER_HOME = "W:\streamtv\.gradle-user-home"
$env:PATH = "$msvc\bin\Hostx64\x64;C:\Program Files (x86)\Windows Kits\10\bin\$sdk\x64;$env:JAVA_HOME\bin;$env:USERPROFILE\.cargo\bin;$env:PATH"
$env:LIB = "$msvc\lib\x64;C:\Program Files (x86)\Windows Kits\10\Lib\$sdk\ucrt\x64;C:\Program Files (x86)\Windows Kits\10\Lib\$sdk\um\x64"
$env:INCLUDE = "$msvc\include;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\ucrt;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\um;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\shared"

Set-Location "$PSScriptRoot\.."
npx tauri android build --apk --target aarch64 --debug --ci
