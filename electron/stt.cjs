// Speech to text for live verse detection. Short recordings from the microphone are sent to
// OpenAI's transcription API with the church's own OpenAI key (the key saved in the AI assistant,
// read from the same encrypted file). Nothing is kept after transcription.
const path = require('node:path');
const fs = require('node:fs');
const { safeStorage } = require('electron');

const MODEL = 'gpt-4o-mini-transcribe';
const HINT = 'A sermon in church. The preacher reads Bible references such as John 3:16, Romans chapter 8 verse 28, First Corinthians 13, Psalm 23, Genesis 1:1.';

function openaiKey(app) {
  try {
    const enc = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'ai-keys.json'), 'utf8')).openai;
    return enc ? safeStorage.decryptString(Buffer.from(enc, 'base64')) : '';
  } catch {
    return '';
  }
}

function register(ipcMain, app) {
  ipcMain.handle('stt:available', () => !!openaiKey(app));
  ipcMain.handle('stt:transcribe', async (_e, bytes, mime, context) => {
    const key = openaiKey(app);
    if (!key) throw new Error('Add an OpenAI key in the Assistant to listen with the microphone.');
    const form = new FormData();
    const ext = /ogg/.test(mime) ? 'ogg' : /mp4/.test(mime) ? 'mp4' : 'webm';
    form.append('file', new Blob([Buffer.from(bytes)], { type: mime }), `speech.${ext}`);
    form.append('model', MODEL);
    form.append('response_format', 'text');
    form.append('prompt', `${HINT} ${String(context || '').slice(-300)}`);
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
    const text = await res.text();
    if (!res.ok) {
      let msg = text;
      try {
        msg = JSON.parse(text).error?.message ?? text;
      } catch {}
      throw new Error(res.status === 401 ? 'The OpenAI key was not accepted.' : `Transcription failed: ${msg.slice(0, 200)}`);
    }
    return text.trim();
  });
}

module.exports = { register };
