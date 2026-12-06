// Phone remote: a small web server on the church network. Phones open the address, type the PIN,
// and can move slides, jump to an item, black the screen, page sermon notes and message the stage.
// Off until switched on in the app. Nothing here reaches the internet.
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let server = null;
let pin = '';
let port = 0;
let state = null; // latest state pushed by the control window
const clients = new Set(); // SSE responses
const failures = new Map(); // ip -> { count, until }

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

function status() {
  return { on: !!server, port, pin: server ? pin : '', urls: server ? lanAddresses().map((ip) => `http://${ip}:${port}/`) : [], clients: clients.size };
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
    pin = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    const page = fs.readFileSync(path.join(__dirname, 'remote.html'), 'utf8');
    server = http.createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://x');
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

function stop() {
  for (const c of clients) c.end();
  clients.clear();
  if (server) server.close();
  server = null;
  return status();
}

function register(ipcMain, { getWin }) {
  ipcMain.handle('remote:status', () => status());
  ipcMain.handle('remote:start', async (_e, p) => {
    try {
      return await start(getWin, Number(p) || 8787);
    } catch (e) {
      if (e && e.code === 'EADDRINUSE') return start(getWin, 0);
      throw e;
    }
  });
  ipcMain.handle('remote:stop', () => stop());
  ipcMain.on('remote:state', (_e, s) => {
    state = s;
    if (server) broadcast();
  });
}

module.exports = { register, stop };
