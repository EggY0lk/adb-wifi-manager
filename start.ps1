# Start script for Windows (PowerShell)
# Optional: set $env:ADB_PATH to your adb.exe if it's not on PATH.
Set-Location $PSScriptRoot
if (-not (Test-Path "node_modules")) { npm install }
node index.js
