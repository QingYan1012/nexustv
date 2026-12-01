param(
  [switch]$Release
)

$ErrorActionPreference = "Stop"
$sdk = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\Lib" -Directory | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty Name
$msvc = Get-ChildItem "C:\Program Files\Microsoft Visual Studio\18\Community\VC\Tools\MSVC" -Directory | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName

$env:PATH = "$msvc\bin\Hostx64\x64;C:\Program Files (x86)\Windows Kits\10\bin\$sdk\x64;$env:USERPROFILE\.cargo\bin;$env:PATH"
$env:LIB = "$msvc\lib\x64;C:\Program Files (x86)\Windows Kits\10\Lib\$sdk\ucrt\x64;C:\Program Files (x86)\Windows Kits\10\Lib\$sdk\um\x64"
$env:INCLUDE = "$msvc\include;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\ucrt;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\um;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\shared"

Set-Location "$PSScriptRoot\..\src-tauri"
if ($Release) {
  Set-Location "$PSScriptRoot\.."
  npm run build
  Set-Location "$PSScriptRoot\..\src-tauri"
  cargo build --release --offline
  Write-Host "Release binary: src-tauri\target\release\nexustv.exe" -ForegroundColor Green
} else {
  cargo build --offline
  Start-Process "$PSScriptRoot\..\src-tauri\target\debug\nexustv.exe"
}
