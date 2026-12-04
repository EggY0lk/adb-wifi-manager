const express = require('express');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const AdmZip = require('adm-zip');

const app = express();
const PORT = 3000;
const HOST = '127.0.0.1';

const BIN_DIR = path.join(__dirname, 'bin');
let ADB_BIN = process.env.ADB_PATH || null;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DEVICE_RE = /^[A-Za-z0-9._:-]+$/;
const IP_RE = /^(\d{1,3}\.){3}\d{1,3}$/;
const MAC_RE = /^([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$/;

function runAdb(args, stdinData) {
  return new Promise((resolve) => {
    const bin = ADB_BIN || 'adb';
    const child = spawn(bin, args, { shell: false });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill('SIGKILL'); } catch (e) {}
    }, 30000);

    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });

    if (stdinData !== undefined && stdinData !== null) {
      child.stdin.write(stdinData);
      child.stdin.end();
    }

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        code: timedOut ? -1 : code,
        stdout: stdout.trim(),
        stderr: timedOut ? 'Command timed out' : stderr.trim(),
      });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout: '', stderr: err.message });
    });
  });
}

function parseScanResults(text) {
  const nodes = [];
  for (const rawLine of (text || '').split('\n')) {
    const line = rawLine.trim();
    const m = line.match(/^([0-9a-fA-F:]{17})\s+(\d+)\s+(-?\d+)(?:\([^)]*\))?\s+[\d.]+\s*(.*)$/);
    if (!m) continue;
    const bssid = m[1].toLowerCase();
    const freq = parseInt(m[2], 10);
    const rssi = parseInt(m[3], 10);
    let rest = m[4].trim();
    let ssid = rest;
    const bracketIdx = rest.indexOf('[');
    if (bracketIdx >= 0) ssid = rest.slice(0, bracketIdx).trim();
    let band = '2.4GHz';
    if (freq >= 5925) band = '6GHz';
    else if (freq >= 3000) band = '5GHz';
    nodes.push({ bssid, frequency: freq, band, rssi, ssid });
  }
  return nodes;
}

function needDevice(deviceId, res) {
  if (!deviceId || !DEVICE_RE.test(deviceId)) {
    res.status(400).json({ error: 'Invalid or missing device id' });
    return false;
  }
  return true;
}

app.get('/api/devices', async (req, res) => {
  const r = await runAdb(['devices', '-l']);
  const devices = [];
  for (const line of (r.stdout || '').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('List of devices')) continue;
    const parts = t.split(/\s+/);
    devices.push({ id: parts[0], state: parts[1] || 'unknown', info: parts.slice(2).join(' ') });
  }
  res.json({ command: 'adb devices -l', devices, stdout: r.stdout, stderr: r.stderr, code: r.code });
});

const ADDR_RE = /^[\w.\-]+:\d+$/;

app.post('/api/pair-wireless', async (req, res) => {
  const address = String(req.body.address || '').trim();
  const code = String(req.body.code || '').trim();
  if (!ADDR_RE.test(address)) {
    return res.status(400).json({ error: 'Invalid pairing address (expected host:port)' });
  }
  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Pairing code must be 6 digits' });
  }
  const r = await runAdb(['pair', address], code + '\n');
  res.json({
    command: `adb pair ${address}  (code: ***)`,
    stdout: r.stdout,
    stderr: r.stderr,
    code: r.code,
  });
});

app.post('/api/connect-wireless', async (req, res) => {
  const address = String(req.body.address || '').trim();
  if (!ADDR_RE.test(address)) {
    return res.status(400).json({ error: 'Invalid address (expected host:port)' });
  }
  const r = await runAdb(['connect', address]);
  res.json({ command: `adb connect ${address}`, stdout: r.stdout, stderr: r.stderr, code: r.code });
});

app.post('/api/disconnect', async (req, res) => {
  const r = await runAdb(['disconnect']);
  res.json({ command: 'adb disconnect', stdout: r.stdout, stderr: r.stderr, code: r.code });
});

app.post('/api/wifi/status', async (req, res) => {
  const deviceId = String(req.body.deviceId || '').trim();
  if (!needDevice(deviceId, res)) return;
  const r = await runAdb(['-s', deviceId, 'shell', 'cmd', 'wifi', 'status']);
  res.json({ command: `adb -s ${deviceId} shell cmd wifi status`, stdout: r.stdout, stderr: r.stderr, code: r.code });
});

app.post('/api/wifi/scan', async (req, res) => {
  const deviceId = String(req.body.deviceId || '').trim();
  if (!needDevice(deviceId, res)) return;
  const startRes = await runAdb(['-s', deviceId, 'shell', 'cmd', 'wifi', 'start-scan']);
  await new Promise((resolve) => setTimeout(resolve, 2000));
  const listRes = await runAdb(['-s', deviceId, 'shell', 'cmd', 'wifi', 'list-scan-results']);
  const nodes = parseScanResults(listRes.stdout);
  res.json({
    command: `adb -s ${deviceId} shell cmd wifi list-scan-results`,
    startStdout: startRes.stdout,
    startStderr: startRes.stderr,
    stdout: listRes.stdout,
    stderr: listRes.stderr,
    code: listRes.code,
    nodes,
  });
});

app.post('/api/wifi/disconnect', async (req, res) => {
  const deviceId = String(req.body.deviceId || '').trim();
  if (!needDevice(deviceId, res)) return;
  const r = await runAdb(['-s', deviceId, 'shell', 'cmd', 'wifi', 'disconnect']);
  res.json({ command: `adb -s ${deviceId} shell cmd wifi disconnect`, stdout: r.stdout, stderr: r.stderr, code: r.code });
});

app.post('/api/wifi/connect', async (req, res) => {
  const deviceId = String(req.body.deviceId || '').trim();
  const ssid = String(req.body.ssid || '');
  const bssid = String(req.body.bssid || '').trim().replace(/-/g, ':').toLowerCase();
  const security = String(req.body.security || '').trim();
  const password = String(req.body.password || '');

  if (!needDevice(deviceId, res)) return;
  if (!ssid) return res.status(400).json({ error: 'SSID required' });
  if (!MAC_RE.test(bssid)) return res.status(400).json({ error: 'Invalid BSSID/MAC format' });
  if (!['wpa2', 'wpa3', 'open'].includes(security)) {
    return res.status(400).json({ error: 'Invalid security type' });
  }
  const args = ['-s', deviceId, 'shell', 'cmd', 'wifi', 'connect-network', ssid, security];
  if (security !== 'open' && password) args.push(password);
  args.push('-b', bssid);

  const masked = security !== 'open'
    ? `adb -s ${deviceId} shell cmd wifi connect-network "${ssid}" ${security} ${password ? '***' : '(saved)'} -b ${bssid}`
    : `adb -s ${deviceId} shell cmd wifi connect-network "${ssid}" ${security} -b ${bssid}`;

  const steps = [];

  // 1. Turn Wi-Fi off
  const offRes = await runAdb(['-s', deviceId, 'shell', 'cmd', 'wifi', 'set-wifi-enabled', 'disabled']);
  steps.push({
    label: 'wifi-off',
    command: `adb -s ${deviceId} shell cmd wifi set-wifi-enabled disabled`,
    stdout: offRes.stdout,
    stderr: offRes.stderr,
    code: offRes.code,
  });

  // 2. Wait briefly
  await new Promise((resolve) => setTimeout(resolve, 1500));

  // 3. Turn Wi-Fi on
  const onRes = await runAdb(['-s', deviceId, 'shell', 'cmd', 'wifi', 'set-wifi-enabled', 'enabled']);
  steps.push({
    label: 'wifi-on',
    command: `adb -s ${deviceId} shell cmd wifi set-wifi-enabled enabled`,
    stdout: onRes.stdout,
    stderr: onRes.stderr,
    code: onRes.code,
  });

  // 4. Wait for Wi-Fi stack to come up
  await new Promise((resolve) => setTimeout(resolve, 3000));

  // 5. Connect to the specific BSSID
  const connRes = await runAdb(args);
  steps.push({
    label: 'connect-network',
    command: masked,
    stdout: connRes.stdout,
    stderr: connRes.stderr,
    code: connRes.code,
  });

  const stdout = steps.map((s) => `[${s.label}]\n${s.stdout || ''}`).join('\n');
  const stderr = steps.map((s) => s.stderr || '').filter(Boolean).join('\n');
  res.json({ command: masked, steps, stdout, stderr, code: connRes.code });
});

function adbBinaryName() {
  return process.platform === 'win32' ? 'adb.exe' : 'adb';
}

function localAdbPath() {
  return path.join(BIN_DIR, 'platform-tools', adbBinaryName());
}

function findAdbSync() {
  if (ADB_BIN && fs.existsSync(ADB_BIN)) return ADB_BIN;
  if (process.env.ADB_PATH && fs.existsSync(process.env.ADB_PATH)) return process.env.ADB_PATH;
  try {
    const { execFileSync } = require('child_process');
    execFileSync('adb', ['version'], { stdio: 'ignore' });
    return 'adb';
  } catch (e) {}
  const local = localAdbPath();
  if (fs.existsSync(local)) return local;
  return null;
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        fs.unlinkSync(dest);
        return resolve(downloadFile(res.headers.location, dest));
      }
      if (res.statusCode !== 200) {
        file.close();
        try { fs.unlinkSync(dest); } catch (e) {}
        return reject(new Error('Download failed: HTTP ' + res.statusCode));
      }
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
    }).on('error', (err) => {
      try { fs.unlinkSync(dest); } catch (e) {}
      reject(err);
    });
  });
}

async function ensureAdb() {
  const found = findAdbSync();
  if (found) {
    ADB_BIN = found;
    console.log('Using adb:', found);
    return found;
  }
  console.log('adb not found. Downloading Android Platform-Tools for', process.platform, '...');
  fs.mkdirSync(BIN_DIR, { recursive: true });
  const platform = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'darwin' : 'linux';
  const url = `https://dl.google.com/android/repository/platform-tools-latest-${platform}.zip`;
  const zipPath = path.join(BIN_DIR, 'platform-tools.zip');
  await downloadFile(url, zipPath);
  const zip = new AdmZip(zipPath);
  zip.extractAllTo(BIN_DIR, true);
  try { fs.unlinkSync(zipPath); } catch (e) {}
  const local = localAdbPath();
  if (!fs.existsSync(local)) throw new Error('adb not found after extraction');
  if (process.platform !== 'win32') {
    try { fs.chmodSync(local, 0o755); } catch (e) {}
  }
  ADB_BIN = local;
  console.log('Downloaded adb to:', local);
  return local;
}

ensureAdb().then(() => {
  app.listen(PORT, HOST, () => {
    console.log(`ADB Wi-Fi Manager running at http://${HOST}:${PORT}`);
  });
}).catch((err) => {
  console.error('Failed to obtain adb:', err.message);
  process.exit(1);
});
