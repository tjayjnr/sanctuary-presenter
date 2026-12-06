// Sanctuary Presenter: built-in AI assistant, main-process side.
// API keys are encrypted with the operating system's key store (Windows DPAPI / macOS Keychain)
// through Electron's safeStorage and never leave this process: the control window only learns
// whether a key is saved and its last 4 characters. All calls to Claude / OpenAI happen here.
const path = require('node:path');
const fs = require('node:fs');
const { safeStorage } = require('electron');

const PROVIDERS = ['anthropic', 'openai'];

function keyFile(app) {
  return path.join(app.getPath('userData'), 'ai-keys.json');
}

function readKeys(app) {
  try {
    return JSON.parse(fs.readFileSync(keyFile(app), 'utf8'));
  } catch {
    return {};
  }
}

function getKey(app, provider) {
  const enc = readKeys(app)[provider];
  if (!enc) return '';
  try {
    return safeStorage.decryptString(Buffer.from(enc, 'base64'));
  } catch {
    return '';
  }
}

function setKey(app, provider, key) {
  if (!PROVIDERS.includes(provider)) throw new Error('Unknown AI provider');
  const keys = readKeys(app);
  if (key) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is not available on this computer, so the key was not saved.');
    keys[provider] = safeStorage.encryptString(key.trim()).toString('base64');
  } else delete keys[provider];
  fs.mkdirSync(path.dirname(keyFile(app)), { recursive: true });
  fs.writeFileSync(keyFile(app), JSON.stringify(keys));
}

function keyStatus(app) {
  const out = {};
  for (const p of PROVIDERS) {
    const k = getKey(app, p);
    out[p] = k ? { saved: true, hint: k.slice(-4) } : { saved: false, hint: '' };
  }
  out.secure = safeStorage.isEncryptionAvailable();
  return out;
}

function needKey(app, provider) {
  const k = getKey(app, provider);
  if (!k) throw new Error(provider === 'openai' ? 'No OpenAI key saved. Add one in AI settings.' : 'No Claude key saved. Add one in AI settings.');
  return k;
}

function friendly(e) {
  const status = e && e.status;
  if (status === 401) return 'The API key was rejected. Check it in AI settings.';
  if (status === 403) return 'This API key is not allowed to use that model.';
  if (status === 404) return 'That model was not found. Pick another model in AI settings.';
  if (status === 429) return 'Rate limit or credit limit reached. Wait a moment, or check your account billing.';
  if (status && status >= 500) return 'The AI service is busy right now. Try again in a moment.';
  if (e && /fetch failed|ENOTFOUND|ECONN|network/i.test(String(e.message))) return 'Could not reach the AI service. Check the internet connection.';
  return String((e && e.message) || e).split('\n')[0];
}

async function runClaude(app, req) {
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new (Anthropic.default || Anthropic)({ apiKey: needKey(app, 'anthropic') });
  const res = await client.beta.messages.create({
    model: req.model,
    max_tokens: 16000,
    system: req.system,
    messages: [{ role: 'user', content: req.prompt }],
    output_config: { effort: req.effort || 'medium', ...(req.schema ? { format: { type: 'json_schema', schema: req.schema } } : {}) },
    // If a request is declined by a safety check, retry automatically on the recommended fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  });
  if (res.stop_reason === 'refusal') throw new Error('Claude declined this request. Try rewording it.');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (res.stop_reason === 'max_tokens') throw new Error('The answer was too long and got cut off. Ask for something shorter.');
  return text;
}

async function runOpenAI(app, req) {
  const OpenAI = require('openai');
  const client = new (OpenAI.default || OpenAI)({ apiKey: needKey(app, 'openai') });
  const res = await client.responses.create({
    model: req.model,
    instructions: req.system,
    input: req.prompt,
    ...(req.schema ? { text: { format: { type: 'json_schema', name: 'result', schema: req.schema, strict: true } } } : {}),
  });
  return res.output_text;
}

async function imageOpenAI(app, req) {
  const OpenAI = require('openai');
  const client = new (OpenAI.default || OpenAI)({ apiKey: needKey(app, 'openai') });
  const res = await client.images.generate({ model: req.model, prompt: req.prompt, size: req.size || '1536x1024', n: 1 });
  const b64 = res.data && res.data[0] && res.data[0].b64_json;
  if (!b64) throw new Error('No picture came back. Try a different description.');
  return `data:image/png;base64,${b64}`;
}

// Save a picture made in the assistant (flier or background) into the media library folder.
async function saveImage(app, { name, dataUrl }) {
  const m = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(dataUrl || '');
  if (!m) throw new Error('Not a picture');
  const dir = path.join(app.getPath('userData'), 'media');
  await fs.promises.mkdir(dir, { recursive: true });
  const safe = String(name || 'image').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 60);
  const file = `${require('node:crypto').randomUUID().slice(0, 8)}-${safe}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  await fs.promises.writeFile(path.join(dir, file), Buffer.from(m[2], 'base64'));
  return `media://local/${encodeURIComponent(file)}`;
}

// One step of the agent conversation. The control window builds the request (messages + tool
// definitions) and runs the tools itself; this only adds the key and makes the call.
async function callAgent(app, { provider, body }) {
  if (provider === 'openai') {
    const OpenAI = require('openai');
    const client = new (OpenAI.default || OpenAI)({ apiKey: needKey(app, 'openai') });
    return JSON.parse(JSON.stringify(await client.responses.create({ ...body, stream: false })));
  }
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new (Anthropic.default || Anthropic)({ apiKey: needKey(app, 'anthropic') });
  return JSON.parse(
    JSON.stringify(
      await client.beta.messages.create({ ...body, stream: false, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
    ),
  );
}

function register(ipcMain, app) {
  ipcMain.handle('ai:call', async (_e, req) => {
    try {
      return { ok: true, data: await callAgent(app, req) };
    } catch (e) {
      return { ok: false, error: friendly(e) };
    }
  });
  ipcMain.handle('ai:saveImage', (_e, req) => saveImage(app, req));
  ipcMain.handle('ai:keys', () => keyStatus(app));
  ipcMain.handle('ai:setKey', (_e, { provider, key }) => {
    setKey(app, provider, key);
    return keyStatus(app);
  });
  ipcMain.handle('ai:run', async (_e, req) => {
    try {
      const text = req.provider === 'openai' ? await runOpenAI(app, req) : await runClaude(app, req);
      return { ok: true, text };
    } catch (e) {
      return { ok: false, error: friendly(e) };
    }
  });
  ipcMain.handle('ai:image', async (_e, req) => {
    try {
      return { ok: true, dataUrl: await imageOpenAI(app, req) };
    } catch (e) {
      return { ok: false, error: friendly(e) };
    }
  });
}

module.exports = { register };
