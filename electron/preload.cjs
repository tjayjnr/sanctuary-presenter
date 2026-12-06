const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sp', {
  isElectron: true,
  platform: process.platform,
  loadStore: () => ipcRenderer.invoke('store:load'),
  saveStore: (data) => ipcRenderer.invoke('store:save', data),
  importMedia: () => ipcRenderer.invoke('media:import'),
  openTextFiles: (opts) => ipcRenderer.invoke('files:openText', opts),
  saveTextFile: (defaultName, text) => ipcRenderer.invoke('files:saveText', { defaultName, text }),
  listScreens: () => ipcRenderer.invoke('screens:list'),
  openOutput: (cfg) => ipcRenderer.invoke('output:open', cfg),
  closeOutput: (id) => ipcRenderer.invoke('output:close', id),
  listOpenOutputs: () => ipcRenderer.invoke('output:list'),
  onScreensChanged: (cb) => {
    const fn = (_e, s) => cb(s);
    ipcRenderer.on('screens:changed', fn);
    return () => ipcRenderer.removeListener('screens:changed', fn);
  },
  getText: (url, token) => ipcRenderer.invoke('net:getText', url, token),
  saveBible: (id, json) => ipcRenderer.invoke('bible:save', id, json),
  loadBible: (id) => ipcRenderer.invoke('bible:load', id),
  deleteBible: (id) => ipcRenderer.invoke('bible:delete', id),
  appVersion: () => ipcRenderer.invoke('app:version'),
  openBand: () => ipcRenderer.invoke('band:open'),
  updateStatus: () => ipcRenderer.invoke('update:status'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateStatus: (cb) => {
    const fn = (_e, s) => cb(s);
    ipcRenderer.on('update:status', fn);
    return () => ipcRenderer.removeListener('update:status', fn);
  },
  onOutputClosed: (cb) => {
    const fn = (_e, id) => cb(id);
    ipcRenderer.on('output:closed', fn);
    return () => ipcRenderer.removeListener('output:closed', fn);
  },
});

// Built-in AI assistant. Keys stay in the main process; this only exposes status and requests.
contextBridge.exposeInMainWorld('spAI', {
  keys: () => ipcRenderer.invoke('ai:keys'),
  setKey: (provider, key) => ipcRenderer.invoke('ai:setKey', { provider, key }),
  run: (req) => ipcRenderer.invoke('ai:run', req),
  call: (req) => ipcRenderer.invoke('ai:call', req),
  image: (req) => ipcRenderer.invoke('ai:image', req),
  saveImage: (name, dataUrl) => ipcRenderer.invoke('ai:saveImage', { name, dataUrl }),
});

contextBridge.exposeInMainWorld('spSpotify', {
  status: () => ipcRenderer.invoke('spotify:status'),
  login: (clientId) => ipcRenderer.invoke('spotify:login', clientId),
  logout: () => ipcRenderer.invoke('spotify:logout'),
  api: (method, path, body) => ipcRenderer.invoke('spotify:api', method, path, body),
});

contextBridge.exposeInMainWorld('spSpeech', {
  available: () => ipcRenderer.invoke('stt:available'),
  transcribe: (bytes, mime, context) => ipcRenderer.invoke('stt:transcribe', bytes, mime, context),
});

contextBridge.exposeInMainWorld('spPresent', {
  pick: () => ipcRenderer.invoke('present:pick'),
  read: (file) => ipcRenderer.invoke('present:read', file),
  convert: (file) => ipcRenderer.invoke('present:convert', file),
  saveBytes: (name, bytes) => ipcRenderer.invoke('media:saveBytes', name, bytes),
  deleteMedia: (url) => ipcRenderer.invoke('media:delete', url),
});

// Phone remote: a LAN web page that can move slides. Off until switched on.
contextBridge.exposeInMainWorld('spRemote', {
  status: () => ipcRenderer.invoke('remote:status'),
  start: (port) => ipcRenderer.invoke('remote:start', port),
  stop: () => ipcRenderer.invoke('remote:stop'),
  push: (state) => ipcRenderer.send('remote:state', state),
  pushLive: (state) => ipcRenderer.send('overlay:live', state),
  startOverlay: () => ipcRenderer.invoke('overlay:start'),
  stopOverlay: () => ipcRenderer.invoke('overlay:stop'),
  newOverlayKey: () => ipcRenderer.invoke('overlay:newKey'),
  onCommand: (cb) => {
    const fn = (_e, c) => cb(c);
    ipcRenderer.on('remote:cmd', fn);
    return () => ipcRenderer.removeListener('remote:cmd', fn);
  },
});

// Service archive: a chosen folder (e.g. Google Drive for desktop) or Google Drive directly.
contextBridge.exposeInMainWorld('spArchive', {
  status: () => ipcRenderer.invoke('archive:status'),
  pickFolder: () => ipcRenderer.invoke('archive:pickFolder'),
  clearFolder: () => ipcRenderer.invoke('archive:clearFolder'),
  openFolder: () => ipcRenderer.invoke('archive:openFolder'),
  writeFolder: (name, files) => ipcRenderer.invoke('archive:writeFolder', name, files),
  driveLogin: (clientId, secret) => ipcRenderer.invoke('gdrive:login', clientId, secret),
  driveLogout: () => ipcRenderer.invoke('gdrive:logout'),
  driveUpload: (name, files) => ipcRenderer.invoke('gdrive:upload', name, files),
});

// Stage lighting over Art-Net / sACN.
contextBridge.exposeInMainWorld('spDmx', {
  config: (c) => ipcRenderer.invoke('dmx:config', c),
  frame: (values, fadeMs) => ipcRenderer.invoke('dmx:frame', values, fadeMs),
  status: () => ipcRenderer.invoke('dmx:status'),
});
