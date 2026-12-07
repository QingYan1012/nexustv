$ErrorActionPreference = "Stop"

$sdk = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\Lib" -Directory | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty Name
$msvc = Get-ChildItem "C:\Program Files\Microsoft Visual Studio\18\Community\VC\Tools\MSVC" -Directory | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName

$env:PATH = "$msvc\bin\Hostx64\x64;C:\Program Files (x86)\Windows Kits\10\bin\$sdk\x64;$env:USERPROFILE\.cargo\bin;$env:PATH"
$env:LIB = "$msvc\lib\x64;C:\Program Files (x86)\Windows Kits\10\Lib\$sdk\ucrt\x64;C:\Program Files (x86)\Windows Kits\10\Lib\$sdk\um\x64"
$env:INCLUDE = "$msvc\include;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\ucrt;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\um;C:\Program Files (x86)\Windows Kits\10\Include\$sdk\shared"

Set-Location "$PSScriptRoot\.."
npx tauri build --no-bundle --ci
if ($LASTEXITCODE -ne 0) { throw "tauri build --no-bundle failed with exit code $LASTEXITCODE" }

Write-Host "Portable Release EXE ready: src-tauri\target\release\nexustv.exe"
