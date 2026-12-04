# ADB Wi-Fi Manager

Lightweight single-page local web app for controlling an Android phone (over USB or Wi-Fi ADB) from a laptop: manage ADB connections and force-connect to a specific Wi-Fi BSSID.

## Prerequisites

- USB Debugging enabled on the phone (Settings → Developer options → USB debugging).
- Phone and laptop on the same network if using wireless ADB.
- `adb` is **auto-provisioned**: if not found on PATH, the server downloads Android Platform-Tools for your OS into `./bin` on first run (requires internet once). You can also set `ADB_PATH` to an existing adb binary.

## Run

Windows (PowerShell):
```powershell
.\start.ps1
```

Or manually:
```powershell
$env:ADB_PATH = "C:\Users\TPLink\AppData\Local\Microsoft\WinGet\Packages\Google.PlatformTools_Microsoft.Winget.Source_8wekyb3d8bbwe\platform-tools\adb.exe"
npm install
node index.js
```

macOS/Linux:
```bash
npm install
node index.js
```

Then open `http://127.0.0.1:3000` in your browser.

## Typical wireless flow

1. Plug phone in via USB, click **Refresh Devices**, select it.
2. Click **Enable Wireless Mode (TCP/IP 5555)**.
3. Enter the phone's local IP and click **Connect via Wi-Fi**.
4. Unplug USB; the phone should still appear in the device list.
5. Use **Check Wi-Fi Status** / **Connect to BSSID** as needed.

## Notes

- Server binds strictly to `127.0.0.1:3000` (localhost only).
- All adb invocations use argument arrays (no shell); inputs are validated.
- Wi-Fi password is masked as `***` in the console log.
- Profiles are saved in browser localStorage.

## Troubleshooting

- `spawn adb ENOENT` / adb not found: install Platform-Tools and add to PATH, then restart terminal.
- Device shows `unauthorized`: accept the USB debugging prompt on the phone.
- `connect-network` returns success but Wi-Fi doesn't change: some OEM Android builds require root for `cmd wifi` write operations; try a rooted device or use the phone UI.
- Wireless helper: after "Enable Wireless Mode", the phone must be on the same LAN; enter its IP and click "Connect via Wi-Fi", then accept any pairing prompt.
