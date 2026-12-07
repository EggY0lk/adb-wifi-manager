# ADB Wi-Fi Manager

A small local web app for controlling an Android phone over ADB (USB or Wireless Debugging) from your laptop. It can list devices, help with wireless pairing/connection, scan nearby Wi-Fi nodes, and force-connect the phone to a specific BSSID.

Runs locally on `127.0.0.1:3000` with a dark, mobile-friendly single-page UI.

## Features

- **Device picker** — parses `adb devices -l` and targets commands with `-s <device_id>`.
- **Wireless Debugging helper** — `adb pair <ip:port>` (6-digit code) and `adb connect <ip:port>`, then refreshes the device list.
- **Wi-Fi scan** — runs `cmd wifi start-scan` + `list-scan-results`, groups nodes by SSID, sorts by signal/SSID/frequency, and fills the form on selection.
- **Force BSSID connect** — toggles Wi-Fi off/on, then runs:
  `adb -s <device> shell cmd wifi connect-network "<SSID>" <security> "<password>" -b <bssid>`
  (password optional if the network is already saved on the phone).
- **Wi-Fi status** — shows `cmd wifi status` output so you can confirm the connected BSSID.
- **Saved profiles** — store SSID/BSSID/security/password presets in browser `localStorage`.
- **Live console** — shows the exact commands run and their stdout/stderr (password masked as `***`).
- **Auto adb** — if `adb` is not on PATH, the server downloads Android Platform-Tools into `./bin` on first run (one-time internet). You can also set `ADB_PATH`.

## Prerequisites

- Node.js 18+ (for the local server)
- An Android phone with USB Debugging / Wireless Debugging enabled
- Phone and laptop on the same network for wireless ADB

## Quick start

```bash
git clone <your-repo-url>
cd adb-wifi-manager
npm install
npm start
```

Open http://127.0.0.1:3000

### Windows (PowerShell)

```powershell
npm install
node index.js
```

If `adb` is installed in a custom location:

```powershell
$env:ADB_PATH = "C:\path\to\platform-tools\adb.exe"
node index.js
```

### macOS / Linux

```bash
npm install
node index.js
# or: bash start.sh
```

## How to use

1. **Connect the phone**
   - USB: plug in, allow USB debugging, then click **Refresh Devices**.
   - Wireless (Android 11+): enable *Wireless debugging* on the phone, use **Pair Device** with the pairing IP:port + 6-digit code, then **Connect Wireless** with the connection IP:port.

2. **Scan and pick a BSSID**
   - Select the device, click **Scan Wi-Fi Nodes**.
   - Choose a node from the dropdown (grouped by SSID). SSID and BSSID fields are filled automatically (BSSID normalized to lowercase).

3. **Connect**
   - Enter password if needed (leave blank to try saved credentials on the phone).
   - Click **Connect to BSSID**. The app toggles Wi-Fi off/on and issues the `connect-network` command with `-b <bssid>`.
   - Click **Check Wi-Fi Status** to confirm the connected BSSID.

## Notes & limitations

- The server binds to `127.0.0.1` only and is not intended to be exposed to the network.
- Commands are executed via `spawn` with argument arrays (no shell interpolation). Inputs are validated.
- `cmd wifi connect-network` behavior varies by Android version/OEM. Some builds require root or ignore `-b`; results are shown in the console.
- BSSID must be lowercase for Android's `cmd wifi` to match reliably; the app normalizes this.
- Forcing a specific BSSID on the same SSID can be flaky on some devices/ROMs; the Wi-Fi toggle improves reliability but is not guaranteed.

## Security

- Passwords are masked in the UI log. They are sent only to your local server and passed to `adb` on the same machine.
- Do not expose this server beyond localhost.

## Project structure

```
.
├── index.js          # Express server + adb command endpoints
├── public/
│   └── index.html    # Single-page frontend
├── package.json
├── start.sh
├── start.ps1
└── README.md
```

## License

MIT
