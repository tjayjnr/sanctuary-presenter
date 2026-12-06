// Local network server for two features, each off until switched on in the app:
// - Phone remote: phones open the address, type the PIN, and can move slides, jump to an item,
//   black the screen, page sermon notes and message the stage.
// - Livestream overlay: OBS (or vMix) loads /app/#/output?... as a browser source with a
//   transparent background. It needs the overlay key, which stays the same between restarts.
// Nothing here reaches the internet.
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let server = null;
let pin = '';
let port = 0;
let state = null; // latest state pushed by the control window
let live = null; // latest LiveState, for overlays
const clients = new Set(); // SSE responses (phones)
const liveClients = new Set(); // SSE responses (overlays)
const features = new Set(); // 'remote' | 'overlay'
let overlayKey = '';
let distDir = '';
let mediaDir = () => '';
let keyFile = '';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime' };

function loadKey() {
  if (overlayKey) return overlayKey;
  try {
    overlayKey = fs.readFileSync(keyFile, 'utf8').trim();
  } catch {
    /* first run */
  }
  if (!/^[a-f0-9]{24}$/.test(overlayKey)) {
    overlayKey = crypto.randomBytes(12).toString('hex');
    try {
      fs.writeFileSync(keyFile, overlayKey);
    } catch {
      /* keep in memory */
    }
  }
  return overlayKey;
}

function keyOk(url) {
  const k = String(url.searchParams.get('key') || '');
  return features.has('overlay') && k.length === overlayKey.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(overlayKey));
}

/** Serve a file from inside `root` only. */
function sendFile(req, res, root, rel) {
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root + path.sep)) return send(res, 404, { error: 'Not found' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, { error: 'Not found' });
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

/** media://local/x -> /media/x?key=… so overlays on other programs can load pictures and the logo. */
function liveForWeb() {
  if (!live) return '{}';
  return JSON.stringify(live).replace(/media:\/\/local\/([^"?#\\]+)/g, (_m, f) => `/media/${f}?key=${overlayKey}`);
}
const failures = new Map(); // ip -> { count, until }

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

function status() {
  const on = features.has('remote');
  const ov = features.has('overlay');
  return {
    on,
    port,
    pin: on ? pin : '',
    urls: on ? lanAddresses().map((ip) => `http://${ip}:${port}/`) : [],
    clients: clients.size,
    overlay: ov ? { key: loadKey(), base: `http://127.0.0.1:${port}/app/index.html`, lan: lanAddresses().map((ip) => `http://${ip}:${port}/app/index.html`), clients: liveClients.size } : null,
  };
}

function blocked(ip) {
  const f = failures.get(ip);
  return f && f.until > Date.now();
}
function checkPin(req, url) {
  const ip = req.socket.remoteAddress || '';
  if (blocked(ip)) return false;
  const given = String(req.headers['x-pin'] || url.searchParams.get('pin') || '');
  const ok = given.length === pin.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(pin));
  if (!ok) {
    const f = failures.get(ip) || { count: 0, until: 0 };
    f.count += 1;
    if (f.count >= 8) Object.assign(f, { count: 0, until: Date.now() + 5 * 60_000 });
    failures.set(ip, f);
  } else failures.delete(ip);
  return ok;
}

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function broadcast() {
  const data = `data: ${JSON.stringify(state || {})}\n\n`;
  for (const c of clients) c.write(data);
}

const ALLOWED = new Set(['next', 'prev', 'goto', 'item', 'black', 'hideText', 'clear', 'stageMessage', 'notesPage', 'previewToLive']);

function start(getWin, wanted) {
  return new Promise((resolve, reject) => {
    if (server) return resolve(status());
    const page = fs.readFileSync(path.join(__dirname, 'remote.html'), 'utf8');
    server = http.createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://x');
      // ---- Livestream overlay ----
      if (url.pathname.startsWith('/app/')) {
        if (!features.has('overlay')) return send(res, 404, { error: 'Overlay is off' });
        return sendFile(req, res, distDir, decodeURIComponent(url.pathname.slice(5)) || 'index.html');
      }
      if (url.pathname.startsWith('/media/')) {
        if (!keyOk(url)) return send(res, 401, { error: 'Wrong key' });
        return sendFile(req, res, mediaDir(), decodeURIComponent(url.pathname.slice(7)));
      }
      if (url.pathname === '/api/live') {
        if (!keyOk(url)) return send(res, 401, { error: 'Wrong key' });
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'Access-Control-Allow-Origin': '*' });
        res.write(`data: ${liveForWeb()}\n\n`);
        liveClients.add(res);
        const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
        req.on('close', () => {
          clearInterval(ping);
          liveClients.delete(res);
        });
        return;
      }
      // ---- Phone remote ----
      if (!features.has('remote')) return send(res, 404, { error: 'Phone remote is off' });
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) return send(res, 200, page, 'text/html; charset=utf-8');
      if (url.pathname.startsWith('/api/')) {
        if (!checkPin(req, url)) return send(res, 401, { error: blocked(req.socket.remoteAddress || '') ? 'Too many wrong PINs. Try again in 5 minutes.' : 'Wrong PIN' });
        if (req.method === 'GET' && url.pathname === '/api/events') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
          res.write(`data: ${JSON.stringify(state || {})}\n\n`);
          clients.add(res);
          const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
          req.on('close', () => {
            clearInterval(ping);
            clients.delete(res);
          });
          return;
        }
        if (req.method === 'POST' && url.pathname === '/api/cmd') {
          let body = '';
          req.on('data', (c) => {
            body += c;
            if (body.length > 4096) req.destroy();
          });
          req.on('end', () => {
            let cmd;
            try {
              cmd = JSON.parse(body);
            } catch {
              return send(res, 400, { error: 'Bad request' });
            }
            if (!cmd || !ALLOWED.has(cmd.type)) return send(res, 400, { error: 'Unknown command' });
            const win = getWin();
            if (!win || win.isDestroyed()) return send(res, 503, { error: 'App not ready' });
            win.webContents.send('remote:cmd', { type: cmd.type, itemId: cmd.itemId ? String(cmd.itemId).slice(0, 80) : undefined, index: Number.isFinite(cmd.index) ? cmd.index : undefined, text: typeof cmd.text === 'string' ? cmd.text.slice(0, 300) : undefined, dir: cmd.dir === -1 ? -1 : 1 });
            send(res, 200, { ok: true });
          });
          return;
        }
      }
      send(res, 404, { error: 'Not found' });
    });
    server.on('error', (e) => {
      server = null;
      reject(e);
    });
    server.listen(wanted || 8787, '0.0.0.0', () => {
      port = server.address().port;
      resolve(status());
    });
  });
}

function stopFeature(f) {
  features.delete(f);
  if (f === 'remote') {
    for (const c of clients) c.end();
    clients.clear();
  } else {
    for (const c of liveClients) c.end();
    liveClients.clear();
  }
  if (!features.size && server) {
    server.close();
    server = null;
  }
  return status();
}

async function startFeature(getWin, f) {
  if (f === 'remote') pin = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  if (f === 'overlay') loadKey();
  features.add(f);
  try {
    return await start(getWin, 8787);
  } catch (e) {
    if (e && e.code === 'EADDRINUSE') return start(getWin, 0);
    features.delete(f);
    throw e;
  }
}

function register(ipcMain, { getWin, app, dist, media }) {
  distDir = dist;
  mediaDir = media;
  keyFile = path.join(app.getPath('userData'), 'overlay-key.txt');
  ipcMain.handle('remote:status', () => status());
  ipcMain.handle('remote:start', () => startFeature(getWin, 'remote'));
  ipcMain.handle('remote:stop', () => stopFeature('remote'));
  ipcMain.handle('overlay:start', () => startFeature(getWin, 'overlay'));
  ipcMain.handle('overlay:stop', () => stopFeature('overlay'));
  ipcMain.handle('overlay:newKey', () => {
    overlayKey = '';
    try {
      fs.unlinkSync(keyFile);
    } catch {
      /* none */
    }
    loadKey();
    for (const c of liveClients) c.end();
    liveClients.clear();
    return status();
  });
  ipcMain.on('remote:state', (_e, s) => {
    state = s;
    if (server && features.has('remote')) broadcast();
  });
  ipcMain.on('overlay:live', (_e, s) => {
    live = s;
    if (server && features.has('overlay') && liveClients.size) {
      const data = `data: ${liveForWeb()}\n\n`;
      for (const c of liveClients) c.write(data);
    }
  });
}

module.exports = { register };
