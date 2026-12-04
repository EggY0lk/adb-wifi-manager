#!/usr/bin/env bash
# Startup script for ADB Wi-Fi Manager (laptop)
set -e
cd "$(dirname "$0")"

if ! command -v adb >/dev/null 2>&1; then
  echo "Warning: 'adb' not found on PATH. Install Android Platform-Tools." >&2
fi
if [ ! -d node_modules ]; then
  echo "Installing npm dependencies..."
  npm install
fi

echo "Starting server on http://127.0.0.1:3000"
node index.js
