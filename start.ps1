# Start script for Windows (PowerShell)
$adbDir = "C:\Users\TPLink\AppData\Local\Microsoft\WinGet\Packages\Google.PlatformTools_Microsoft.Winget.Source_8wekyb3d8bbwe\platform-tools"
if (Test-Path (Join-Path $adbDir "adb.exe")) {
    $env:Path = "$adbDir;$env:Path"
    $env:ADB_PATH = Join-Path $adbDir "adb.exe"
}
Set-Location $PSScriptRoot
if (-not (Test-Path "node_modules")) { npm install }
node index.js
