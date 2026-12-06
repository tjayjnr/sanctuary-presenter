// Spotify Connect control. Sign-in uses Authorization Code with PKCE and a loopback redirect
// (http://127.0.0.1:43123/callback), so no client secret is needed. Tokens are encrypted with
// Electron's safeStorage and stay in this process; the control window only asks for API calls.
const { safeStorage, shell } = require('electron');
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PORT = 43123;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing playlist-read-private';

function register(ipcMain, app) {
  const file = path.join(app.getPath('userData'), 'spotify.json');
  let state = load();

  function load() {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      const tok = raw.tokens && safeStorage.isEncryptionAvailable() ? JSON.parse(safeStorage.decryptString(Buffer.from(raw.tokens, 'base64'))) : null;
      return { clientId: raw.clientId || '', tokens: tok };
    } catch {
      return { clientId: '', tokens: null };
    }
  }
  function save() {
    const out = { clientId: state.clientId };
    if (state.tokens && safeStorage.isEncryptionAvailable()) out.tokens = safeStorage.encryptString(JSON.stringify(state.tokens)).toString('base64');
    fs.writeFileSync(file, JSON.stringify(out));
  }

  async function tokenRequest(params) {
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: state.clientId, ...params }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error_description || j.error || `Spotify sign-in failed (${res.status})`);
    state.tokens = {
      access: j.access_token,
      refresh: j.refresh_token || state.tokens?.refresh,
      expires: Date.now() + (j.expires_in - 60) * 1000,
    };
    save();
  }

  async function accessToken() {
    if (!state.tokens) throw new Error('Not connected to Spotify');
    if (Date.now() > state.tokens.expires) await tokenRequest({ grant_type: 'refresh_token', refresh_token: state.tokens.refresh });
    return state.tokens.access;
  }

  let pending = null;
  ipcMain.handle('spotify:status', () => ({ clientId: state.clientId, connected: !!state.tokens, redirect: REDIRECT }));

  ipcMain.handle('spotify:login', async (_e, clientId) => {
    clientId = String(clientId || '').trim();
    if (!/^[0-9a-f]{32}$/i.test(clientId)) throw new Error('That does not look like a Spotify Client ID (32 letters and numbers).');
    state.clientId = clientId;
    save();
    pending?.close();
    const verifier = crypto.randomBytes(48).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const csrf = crypto.randomBytes(12).toString('hex');
    const code = await new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const u = new URL(req.url, REDIRECT);
        if (u.pathname !== '/callback') return res.writeHead(404).end();
        const ok = u.searchParams.get('state') === csrf && u.searchParams.get('code');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<html><body style="font-family:sans-serif;background:#111;color:#eee;display:grid;place-items:center;height:100vh"><h2>${ok ? 'Spotify is connected. You can close this tab and go back to Sanctuary.' : 'Spotify sign-in was cancelled.'}</h2></body></html>`);
        server.close();
        pending = null;
        ok ? resolve(u.searchParams.get('code')) : reject(new Error(u.searchParams.get('error') || 'Sign-in was cancelled'));
      });
      server.on('error', (err) => reject(new Error(`Could not listen for the Spotify sign-in (${err.code}).`)));
      server.listen(PORT, '127.0.0.1', () => {
        const q = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: REDIRECT, code_challenge_method: 'S256', code_challenge: challenge, scope: SCOPES, state: csrf });
        shell.openExternal(`https://accounts.spotify.com/authorize?${q}`);
      });
      pending = { close: () => (server.close(), reject(new Error('Sign-in restarted'))) };
      setTimeout(() => pending && (server.close(), (pending = null), reject(new Error('Spotify sign-in timed out. Try again.'))), 5 * 60 * 1000);
    });
    await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: verifier });
    return true;
  });

  ipcMain.handle('spotify:logout', () => {
    state.tokens = null;
    save();
    return true;
  });

  // Only Spotify Web API paths are allowed.
  ipcMain.handle('spotify:api', async (_e, method, apiPath, body) => {
    if (!/^\/(me|search|tracks|playlists|albums)[\w/?=&%.,:+-]*$/.test(apiPath)) throw new Error('Blocked Spotify request');
    if (!['GET', 'PUT', 'POST'].includes(method)) throw new Error('Blocked Spotify request');
    const res = await fetch(`https://api.spotify.com/v1${apiPath}`, {
      method,
      headers: { Authorization: `Bearer ${await accessToken()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return null;
    const text = await res.text();
    const j = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const msg = j?.error?.message || `Spotify error ${res.status}`;
      const err = res.status === 404 && /device/i.test(msg) ? 'No active Spotify device. Open Spotify on this computer and play anything once.' : res.status === 403 && /premium/i.test(msg) ? 'Playback control needs Spotify Premium.' : msg;
      throw new Error(err);
    }
    return j;
  });
}

module.exports = { register };
