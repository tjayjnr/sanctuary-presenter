// PowerPoint / PDF import, main-process side.
// PowerPoint files become pictures, one per slide: through PowerPoint itself when it is installed
// (Windows) or Keynote (Mac), else through LibreOffice (to PDF, then rendered in the window), else the window falls
// back to the slide text. PDFs are rendered page by page in the window.
const { execFile } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');

const run = (file, args, timeout = 180000) =>
  new Promise((resolve, reject) => execFile(file, args, { timeout, windowsHide: true }, (err, stdout, stderr) => (err ? reject(new Error(stderr || err.message)) : resolve(stdout))));

const safe = (n) => n.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 60);

function sofficePaths() {
  if (process.platform === 'win32')
    return [
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'LibreOffice', 'program', 'soffice.exe'),
      path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'LibreOffice', 'program', 'soffice.exe'),
    ];
  if (process.platform === 'darwin') return ['/Applications/LibreOffice.app/Contents/MacOS/soffice'];
  return ['/usr/bin/soffice', '/usr/bin/libreoffice', '/snap/bin/libreoffice'];
}

async function viaPowerPoint(file, outDir) {
  if (process.platform !== 'win32') return null;
  const ps = `$ErrorActionPreference='Stop'
$app = New-Object -ComObject PowerPoint.Application
$p = $app.Presentations.Open('${file.replace(/'/g, "''")}', $true, $false, $false)
$p.Export('${outDir.replace(/'/g, "''")}', 'PNG', 1920, 1080)
$p.Close()
if ($app.Presentations.Count -eq 0) { $app.Quit() }`;
  try {
    await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps]);
  } catch {
    return null;
  }
  const pngs = (await fs.promises.readdir(outDir)).filter((f) => /\.png$/i.test(f));
  if (!pngs.length) return null;
  return pngs.sort((a, b) => Number(a.match(/\d+/)?.[0] ?? 0) - Number(b.match(/\d+/)?.[0] ?? 0)).map((f) => path.join(outDir, f));
}

/** Mac: Keynote opens PowerPoint files and exports them to PDF. */
async function viaKeynote(file, outDir) {
  if (process.platform !== 'darwin' || !fs.existsSync('/Applications/Keynote.app')) return null;
  const out = path.join(outDir, 'keynote.pdf');
  const q = (p) => JSON.stringify(p);
  const script = [
    'tell application "Keynote"',
    `set d to open (POSIX file ${q(file)})`,
    `export d to (POSIX file ${q(out)}) as PDF`,
    'close d saving no',
    'end tell',
  ];
  try {
    await run('/usr/bin/osascript', script.flatMap((l) => ['-e', l]));
    return await fs.promises.readFile(out);
  } catch {
    return null;
  }
}

async function viaLibreOffice(file, outDir) {
  for (const bin of sofficePaths()) {
    if (!fs.existsSync(bin)) continue;
    try {
      await run(bin, ['--headless', '--convert-to', 'pdf', '--outdir', outDir, file]);
      const pdf = (await fs.promises.readdir(outDir)).find((f) => /\.pdf$/i.test(f));
      if (pdf) return fs.promises.readFile(path.join(outDir, pdf));
    } catch {
      /* try the next one */
    }
  }
  return null;
}

function register(ipcMain, { dialog, getWin, mediaDir }) {
  ipcMain.handle('present:pick', async () => {
    const res = await dialog.showOpenDialog(getWin(), {
      title: 'Import a presentation',
      properties: ['openFile'],
      filters: [{ name: 'Presentations and PDFs', extensions: ['pptx', 'ppt', 'odp', 'pdf', 'key'] }],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const file = res.filePaths[0];
    return { path: file, name: path.basename(file, path.extname(file)), ext: path.extname(file).slice(1).toLowerCase() };
  });

  ipcMain.handle('present:read', async (_e, file) => new Uint8Array(await fs.promises.readFile(file)));

  ipcMain.handle('present:convert', async (_e, file) => {
    const tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'sp-pres-'));
    try {
      const pngs = await viaPowerPoint(file, tmp);
      if (pngs) {
        await fs.promises.mkdir(mediaDir(), { recursive: true });
        const tag = crypto.randomUUID().slice(0, 8);
        const urls = [];
        for (let i = 0; i < pngs.length; i++) {
          const stored = `${tag}-${safe(path.basename(file, path.extname(file)))}-${i + 1}.png`;
          await fs.promises.copyFile(pngs[i], path.join(mediaDir(), stored));
          urls.push(`media://local/${encodeURIComponent(stored)}`);
        }
        return { images: urls, via: 'PowerPoint' };
      }
      const key = await viaKeynote(file, tmp);
      if (key) return { pdf: new Uint8Array(key), via: 'Keynote' };
      const pdf = await viaLibreOffice(file, tmp);
      if (pdf) return { pdf: new Uint8Array(pdf), via: 'LibreOffice' };
      return { none: true };
    } finally {
      fs.promises.rm(tmp, { recursive: true, force: true }).catch(() => {});
    }
  });

  ipcMain.handle('media:saveBytes', async (_e, name, bytes) => {
    await fs.promises.mkdir(mediaDir(), { recursive: true });
    const stored = `${crypto.randomUUID().slice(0, 8)}-${safe(name)}`;
    await fs.promises.writeFile(path.join(mediaDir(), stored), Buffer.from(bytes));
    return `media://local/${encodeURIComponent(stored)}`;
  });
  // Remove a file the app saved earlier (only inside the media folder).
  ipcMain.handle('media:delete', async (_e, url) => {
    const m = /^media:\/\/local\/(.+)$/.exec(String(url || ''));
    if (!m) return false;
    const file = path.normalize(path.join(mediaDir(), decodeURIComponent(m[1])));
    if (!file.startsWith(mediaDir() + path.sep)) return false;
    await fs.promises.unlink(file).catch(() => {});
    return true;
  });
}

module.exports = { register };
