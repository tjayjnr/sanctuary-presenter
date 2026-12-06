// Sanctuary Presenter: Electron main process.
// Owns windows (control + outputs), screen detection, file storage and media import.
const { app, BrowserWindow, ipcMain, screen, dialog, protocol, net, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');

// ---- Software updates (installed app only) ----
// Updates download quietly in the background and are only installed when the operator clicks
// "Restart to update" or closes the app, so an update never interrupts a service.
let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}
let updateState = { state: 'idle' };
function sendUpdate(s) {
  updateState = { ...updateState, ...s };
  controlWin?.webContents.send('update:status', updateState);
}
function setupUpdater() {
  if (!autoUpdater || !app.isPackaged) return;
  // Mac builds are not signed by Apple yet, and macOS only installs updates in place for signed apps,
  // so on a Mac the app says a new version is out and opens the download page instead.
  autoUpdater.autoDownload = !IS_MAC;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpdate({ state: 'checking', message: '' }));
  autoUpdater.on('update-available', (i) =>
    sendUpdate(IS_MAC ? { state: 'manual', version: i.version, url: RELEASES } : { state: 'downloading', version: i.version, percent: 0 }),
  );
  autoUpdater.on('update-not-available', () => sendUpdate({ state: 'none' }));
  autoUpdater.on('download-progress', (p) => sendUpdate({ state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => sendUpdate({ state: 'ready', version: i.version }));
  autoUpdater.on('error', (e) => sendUpdate({ state: 'error', message: String(e?.message || e).split('\n')[0] }));
  // Check shortly after start-up, then every 6 hours.
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 8000);
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 6 * 3600 * 1000);
}

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const IS_MAC = process.platform === 'darwin';
const RELEASES = 'https://github.com/tjayjnr/sanctuary-presenter/releases/latest';
const DIST = path.join(__dirname, '..', 'dist');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  { scheme: 'media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true, corsEnabled: true } },
]);

const MIME = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf' };
/** Serves a media file with byte ranges (so audio and video can seek and report their length) and CORS
 *  (so Web Audio, used by the band stem mixer, can read it). */
async function serveFile(file, range) {
  let st;
  try {
    st = await fs.promises.stat(file);
  } catch {
    return new Response('Not found', { status: 404 });
  }
  const headers = { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' };
  const size = st.size;
  const m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (m && size > 0) {
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    start = Math.max(0, start);
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
    const body = Readable.toWeb(fs.createReadStream(file, { start, end }));
    return new Response(body, { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) } });
  }
  return new Response(Readable.toWeb(fs.createReadStream(file)), { status: 200, headers: { ...headers, 'Content-Length': String(size) } });
}

let controlWin = null;
const outputs = new Map(); // outputId -> BrowserWindow

const dataDir = () => app.getPath('userData');
const mediaDir = () => path.join(dataDir(), 'media');
const storeFile = () => path.join(dataDir(), 'library.json');

function pageUrl(hash) {
  return DEV_URL ? `${DEV_URL}/#${hash}` : `app://local/index.html#${hash}`;
}

function createControlWindow() {
  controlWin = new BrowserWindow({
    width: 1600,
    height: 940,
    minWidth: 1200,
    minHeight: 720,
    backgroundColor: '#0e1015',
    title: 'Sanctuary Presenter',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true },
  });
  controlWin.loadURL(pageUrl('/control'));
  controlWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:|sms:)/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  controlWin.on('closed', () => {
    controlWin = null;
    for (const w of outputs.values()) if (!w.isDestroyed()) w.destroy();
    outputs.clear();
    app.quit();
  });
}

function listScreens() {
  const primary = screen.getPrimaryDisplay();
  const controlDisplay = controlWin ? screen.getDisplayMatching(controlWin.getBounds()) : primary;
  return screen.getAllDisplays().map((d, i) => ({
    id: String(d.id),
    label: d.label || `Screen ${i + 1}`,
    width: d.size.width,
    height: d.size.height,
    primary: d.id === primary.id,
    isControl: d.id === controlDisplay.id,
    index: i + 1,
  }));
}

function openOutput({ id, kind, displayId, name }) {
  closeOutput(id);
  const displays = screen.getAllDisplays();
  const target = displays.find((d) => String(d.id) === String(displayId));
  const controlDisplay = controlWin ? screen.getDisplayMatching(controlWin.getBounds()) : null;
  // A real projector/TV gets a borderless full-screen window. If the chosen screen is the
  // operator's own screen (or missing), open a normal window so the control panel stays usable.
  const fullscreen = !!target && (!controlDisplay || target.id !== controlDisplay.id);
  const b = target ? target.bounds : screen.getPrimaryDisplay().workArea;
  const win = new BrowserWindow({
    x: fullscreen ? b.x : b.x + 80,
    y: fullscreen ? b.y : b.y + 80,
    width: fullscreen ? b.width : 960,
    height: fullscreen ? b.height : 540,
    frame: !fullscreen,
    // On a Mac, real full screen opens a new Space with an animation; simple full screen covers the
    // projector (menu bar included) straight away.
    fullscreen: fullscreen && !IS_MAC,
    backgroundColor: '#000000',
    title: name || 'Output',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, backgroundThrottling: false },
  });
  win.loadURL(pageUrl(`/${kind === 'stage' ? 'stage' : 'output'}?id=${encodeURIComponent(id)}`));
  win.once('ready-to-show', () => {
    win.show();
    if (fullscreen) {
      win.setBounds(b);
      if (IS_MAC) win.setSimpleFullScreen(true);
    }
    controlWin?.focus();
  });
  win.on('closed', () => {
    if (outputs.get(id) === win) outputs.delete(id);
    controlWin?.webContents.send('output:closed', id);
  });
  outputs.set(id, win);
  return { fullscreen };
}

function closeOutput(id) {
  const w = outputs.get(id);
  if (w && !w.isDestroyed()) w.destroy();
  outputs.delete(id);
}

function safeName(name) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-80);
}

const IMAGE = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif'];
const VIDEO = ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'];
const AUDIO = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'];

ipcMain.handle('store:load', async () => {
  try {
    return JSON.parse(await fs.promises.readFile(storeFile(), 'utf8'));
  } catch {
    return null;
  }
});

ipcMain.handle('store:save', async (_e, data) => {
  const file = storeFile();
  const tmp = file + '.tmp';
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  await fs.promises.writeFile(tmp, JSON.stringify(data));
  // Keep one backup of the previous library in case anything goes wrong.
  try { await fs.promises.copyFile(file, file + '.bak'); } catch {}
  await fs.promises.rename(tmp, file);
  return true;
});

ipcMain.handle('media:import', async () => {
  const res = await dialog.showOpenDialog(controlWin, {
    title: 'Import images, videos or audio',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Media', extensions: [...IMAGE, ...VIDEO, ...AUDIO] },
      { name: 'All files', extensions: ['*'] },
    ],
  });
  if (res.canceled) return [];
  await fs.promises.mkdir(mediaDir(), { recursive: true });
  const out = [];
  for (const file of res.filePaths) {
    const ext = path.extname(file).slice(1).toLowerCase();
    const kind = IMAGE.includes(ext) ? 'image' : VIDEO.includes(ext) ? 'video' : AUDIO.includes(ext) ? 'audio' : null;
    if (!kind) continue;
    const stored = `${crypto.randomUUID().slice(0, 8)}-${safeName(path.basename(file))}`;
    await fs.promises.copyFile(file, path.join(mediaDir(), stored));
    out.push({ name: path.basename(file, path.extname(file)), kind, url: `media://local/${encodeURIComponent(stored)}` });
  }
  return out;
});

ipcMain.handle('files:openText', async (_e, opts = {}) => {
  const res = await dialog.showOpenDialog(controlWin, {
    title: opts.title || 'Open files',
    properties: ['openFile', 'multiSelections'],
    filters: opts.filters || [{ name: 'Text', extensions: ['txt', 'json'] }],
  });
  if (res.canceled) return [];
  return Promise.all(
    res.filePaths.map(async (f) => ({ name: path.basename(f), text: await fs.promises.readFile(f, 'utf8') })),
  );
});

ipcMain.handle('files:saveText', async (_e, { defaultName, text }) => {
  const res = await dialog.showSaveDialog(controlWin, { defaultPath: defaultName });
  if (res.canceled || !res.filePath) return false;
  await fs.promises.writeFile(res.filePath, text);
  return true;
});

// ---- Online Bible library ----
const BIBLE_HOSTS = ['bible.helloao.org'];
const biblesDir = () => path.join(dataDir(), 'bibles');
const safeId = (id) => String(id).replace(/[^a-zA-Z0-9_.-]/g, '_');
ipcMain.handle('net:getText', async (_e, url, token) => {
  const u = new URL(url);
  if (u.protocol !== 'https:' || ![...BIBLE_HOSTS, 'api.esv.org'].includes(u.hostname)) throw new Error('Host not allowed');
  const r = await net.fetch(url, token && u.hostname === 'api.esv.org' ? { headers: { Authorization: `Token ${token}` } } : undefined);
  if (r.status === 401 || r.status === 403) throw new Error('The ESV key was not accepted. Check it in the Bible tab.');
  if (!r.ok) throw new Error(`Download failed (${r.status})`);
  return r.text();
});
ipcMain.handle('bible:save', async (_e, id, json) => {
  await fs.promises.mkdir(biblesDir(), { recursive: true });
  await fs.promises.writeFile(path.join(biblesDir(), safeId(id) + '.json'), json);
  return true;
});
ipcMain.handle('bible:load', async (_e, id) => {
  try {
    return await fs.promises.readFile(path.join(biblesDir(), safeId(id) + '.json'), 'utf8');
  } catch {
    return null;
  }
});
ipcMain.handle('bible:delete', async (_e, id) => {
  await fs.promises.rm(path.join(biblesDir(), safeId(id) + '.json'), { force: true });
  return true;
});

ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('update:status', () => updateState);
ipcMain.handle('update:check', async () => {
  if (!app.isPackaged || !autoUpdater) {
    sendUpdate({ state: 'unavailable', message: 'Updates work in the installed app, not in developer mode.' });
    return updateState;
  }
  try {
    await autoUpdater.checkForUpdates();
  } catch (e) {
    sendUpdate({ state: 'error', message: String(e?.message || e).split('\n')[0] });
  }
  return updateState;
});
ipcMain.handle('update:install', () => {
  if (autoUpdater && updateState.state === 'ready') autoUpdater.quitAndInstall(false, true);
});
ipcMain.handle('screens:list', () => listScreens());
require('./ai.cjs').register(ipcMain, app);
require('./spotify.cjs').register(ipcMain, app);
require('./stt.cjs').register(ipcMain, app);
require('./remote.cjs').register(ipcMain, { getWin: () => controlWin, app, dist: DIST, media: mediaDir });
require('./dmx.cjs').register(ipcMain);
require('./archive.cjs').register(ipcMain, { app, getWin: () => controlWin });
require('./present.cjs').register(ipcMain, { dialog, getWin: () => controlWin, mediaDir });
// Worship band toolkit: its own window, opened on purpose. It never makes sound until its master switch is on.
let bandWin = null;
ipcMain.handle('band:open', () => {
  if (bandWin && !bandWin.isDestroyed()) {
    bandWin.show();
    bandWin.focus();
    return;
  }
  bandWin = new BrowserWindow({
    width: 1000,
    height: 720,
    minWidth: 720,
    minHeight: 560,
    backgroundColor: '#101114',
    title: 'Band toolkit',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, backgroundThrottling: false },
  });
  bandWin.loadURL(pageUrl('/band'));
  bandWin.on('closed', () => (bandWin = null));
});
ipcMain.handle('output:open', (_e, cfg) => openOutput(cfg));
ipcMain.handle('output:close', (_e, id) => closeOutput(id));
ipcMain.handle('output:list', () => [...outputs.keys()]);

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
    if (!file.startsWith(DIST)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  protocol.handle('media', async (req) => {
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(mediaDir(), decodeURIComponent(pathname)));
    if (!file.startsWith(mediaDir())) return new Response('Not found', { status: 404 });
    return serveFile(file, req.headers.get('range'));
  });

  createControlWindow();
  setupUpdater();
  const notify = () => controlWin?.webContents.send('screens:changed', listScreens());
  screen.on('display-added', notify);
  screen.on('display-removed', notify);
  screen.on('display-metrics-changed', notify);
});

app.on('window-all-closed', () => app.quit());
