// Service archive: after each service, save its order, lyrics, sermon notes and team to
//  - a folder the church picks (for example the Google Drive, OneDrive or Dropbox folder on this PC), or
//  - Google Drive directly, signed in with the church's own Google Cloud "Desktop app" client.
// Google sign-in uses Authorization Code with PKCE and a loopback redirect. Only the drive.file scope
// is asked for, so the app can see only the files it made. Secrets and tokens are encrypted with safeStorage.
const { safeStorage, shell, dialog } = require('electron');
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const ROOT_NAME = 'Sanctuary service archive';

function safeName(s) {
  return String(s || '').replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Service';
}

function register(ipcMain, { app, getWin }) {
  const file = path.join(app.getPath('userData'), 'archive.json');
  let st = load();

  function enc(v) {
    return v && safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(JSON.stringify(v)).toString('base64') : null;
  }
  function dec(v) {
    try {
      return v && safeStorage.isEncryptionAvailable() ? JSON.parse(safeStorage.decryptString(Buffer.from(v, 'base64'))) : null;
    } catch {
      return null;
    }
  }
  function load() {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      return { dir: raw.dir || '', clientId: raw.clientId || '', secret: dec(raw.secret), tokens: dec(raw.tokens), rootId: raw.rootId || '', email: raw.email || '' };
    } catch {
      return { dir: '', clientId: '', secret: null, tokens: null, rootId: '', email: '' };
    }
  }
  function save() {
    fs.writeFileSync(file, JSON.stringify({ dir: st.dir, clientId: st.clientId, secret: enc(st.secret), tokens: enc(st.tokens), rootId: st.rootId, email: st.email }));
  }
  const status = () => ({ dir: st.dir, drive: { clientId: st.clientId, connected: !!st.tokens, email: st.email }, secure: safeStorage.isEncryptionAvailable() });

  ipcMain.handle('archive:status', () => status());

  // ---- Folder on this computer ----
  ipcMain.handle('archive:pickFolder', async () => {
    const r = await dialog.showOpenDialog(getWin(), { title: 'Choose where service archives go (for example your Google Drive folder)', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return status();
    st.dir = r.filePaths[0];
    save();
    return status();
  });
  ipcMain.handle('archive:clearFolder', () => {
    st.dir = '';
    save();
    return status();
  });

  function cleanFiles(files) {
    if (!Array.isArray(files) || files.length > 50) throw new Error('Bad archive');
    return files.map((f) => ({ name: safeName(f.name), mime: String(f.mime || 'text/plain'), data: typeof f.text === 'string' ? Buffer.from(f.text, 'utf8') : Buffer.from(f.bytes || []) }));
  }

  ipcMain.handle('archive:writeFolder', async (_e, folderName, files) => {
    if (!st.dir) throw new Error('Choose an archive folder first');
    const dir = path.join(st.dir, safeName(folderName));
    if (!dir.startsWith(st.dir)) throw new Error('Bad folder name');
    fs.mkdirSync(dir, { recursive: true });
    for (const f of cleanFiles(files)) fs.writeFileSync(path.join(dir, f.name), f.data);
    return dir;
  });
  ipcMain.handle('archive:openFolder', () => st.dir && shell.openPath(st.dir));

  // ---- Google Drive ----
  async function tokenRequest(params) {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: st.clientId, client_secret: st.secret || '', ...params }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error_description || j.error || `Google sign-in failed (${res.status})`);
    st.tokens = { access: j.access_token, refresh: j.refresh_token || st.tokens?.refresh, expires: Date.now() + ((j.expires_in || 3600) - 60) * 1000 };
    save();
  }
  async function token() {
    if (!st.tokens) throw new Error('Not connected to Google Drive');
    if (Date.now() > st.tokens.expires) {
      if (!st.tokens.refresh) throw new Error('Google Drive sign-in expired. Connect again.');
      await tokenRequest({ grant_type: 'refresh_token', refresh_token: st.tokens.refresh });
    }
    return st.tokens.access;
  }
  async function api(url, init = {}) {
    const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${await token()}`, ...(init.headers || {}) } });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error?.message || `Google Drive error ${res.status}`);
    return j;
  }
  async function folder(name, parent) {
    const meta = { name, mimeType: 'application/vnd.google-apps.folder', ...(parent ? { parents: [parent] } : {}) };
    return (await api('https://www.googleapis.com/drive/v3/files?fields=id,webViewLink', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) }));
  }
  async function rootFolder() {
    if (st.rootId) {
      try {
        const f = await api(`https://www.googleapis.com/drive/v3/files/${st.rootId}?fields=id,trashed`);
        if (!f.trashed) return st.rootId;
      } catch {
        /* make a new one */
      }
    }
    st.rootId = (await folder(ROOT_NAME)).id;
    save();
    return st.rootId;
  }

  let pending = null;
  ipcMain.handle('gdrive:login', async (_e, clientId, secret) => {
    clientId = String(clientId || '').trim();
    secret = String(secret || '').trim();
    if (!/\.apps\.googleusercontent\.com$/.test(clientId)) throw new Error('That does not look like a Google OAuth Client ID (it ends in .apps.googleusercontent.com).');
    if (!secret) throw new Error('Paste the client secret too (Google shows it next to the Client ID).');
    st.clientId = clientId;
    st.secret = secret;
    save();
    pending?.close();
    const verifier = crypto.randomBytes(48).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const csrf = crypto.randomBytes(12).toString('hex');
    let redirect = '';
    const code = await new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (u.pathname !== '/') return res.writeHead(404).end();
        const ok = u.searchParams.get('state') === csrf && u.searchParams.get('code');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<html><body style="font-family:sans-serif;background:#111;color:#eee;display:grid;place-items:center;height:100vh"><h2>${ok ? 'Google Drive is connected. You can close this tab and go back to Sanctuary.' : 'Google sign-in was cancelled.'}</h2></body></html>`);
        server.close();
        pending = null;
        ok ? resolve(u.searchParams.get('code')) : reject(new Error(u.searchParams.get('error') || 'Sign-in was cancelled'));
      });
      server.on('error', (err) => reject(new Error(`Could not listen for the Google sign-in (${err.code}).`)));
      server.listen(0, '127.0.0.1', () => {
        redirect = `http://127.0.0.1:${server.address().port}`;
        const q = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirect, code_challenge_method: 'S256', code_challenge: challenge, scope: `${SCOPE} email`, state: csrf, access_type: 'offline', prompt: 'consent' });
        shell.openExternal(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
      });
      pending = { close: () => (server.close(), reject(new Error('Sign-in restarted'))) };
      setTimeout(() => pending && (server.close(), (pending = null), reject(new Error('Google sign-in timed out. Try again.'))), 5 * 60 * 1000);
    });
    await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier });
    try {
      const me = await api('https://www.googleapis.com/oauth2/v3/userinfo');
      st.email = me.email || '';
      save();
    } catch {
      /* email is only for display */
    }
    return status();
  });
  ipcMain.handle('gdrive:logout', () => {
    st.tokens = null;
    st.email = '';
    save();
    return status();
  });
  ipcMain.handle('gdrive:upload', async (_e, folderName, files) => {
    const root = await rootFolder();
    const sub = await folder(safeName(folderName), root);
    for (const f of cleanFiles(files)) {
      const boundary = `sp${crypto.randomBytes(8).toString('hex')}`;
      const meta = JSON.stringify({ name: f.name, parents: [sub.id] });
      const body = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${f.mime}\r\n\r\n`),
        f.data,
        Buffer.from(`\r\n--${boundary}--`),
      ]);
      await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
    }
    return sub.webViewLink || '';
  });
}

module.exports = { register };
