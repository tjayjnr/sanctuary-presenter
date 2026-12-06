// Built-in AI assistant: talks to Claude (Anthropic) or ChatGPT (OpenAI) with the church's own API key.
// Desktop app: keys are encrypted by Windows and every call runs in the main process (electron/ai.cjs).
// Web version: keys are kept in this browser only and calls go straight from the page to the provider.
import { useEffect, useState, useSyncExternalStore } from 'react';

export type Provider = 'anthropic' | 'openai';

export interface AIRequest {
  provider: Provider;
  model: string;
  system: string;
  prompt: string;
  /** JSON schema for a structured answer (every object: all properties required, additionalProperties false). */
  schema?: Record<string, unknown>;
  effort?: 'low' | 'medium' | 'high';
}

export interface KeyStatus {
  anthropic: { saved: boolean; hint: string };
  openai: { saved: boolean; hint: string };
  secure: boolean;
}

declare global {
  interface Window {
    spAI?: {
      keys(): Promise<KeyStatus>;
      setKey(provider: Provider, key: string): Promise<KeyStatus>;
      run(req: AIRequest): Promise<{ ok: true; text: string } | { ok: false; error: string }>;
      call(req: { provider: Provider; body: Record<string, unknown> }): Promise<{ ok: true; data: unknown } | { ok: false; error: string }>;
      image(req: { model: string; prompt: string; size?: string }): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }>;
      saveImage(name: string, dataUrl: string): Promise<string>;
    };
  }
}

// ---------- Models ----------

export const CLAUDE_MODELS = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5 (best quality)' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5 (faster, lower cost)' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5 (fastest, cheapest)' },
];
export const OPENAI_MODELS = [
  { id: 'gpt-6.2-astra', name: 'GPT-6.2 Astra (best quality)' },
  { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol (balanced)' },
  { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra (fast)' },
];
export const OPENAI_IMAGE_MODELS = [
  { id: 'gpt-image-2.6-sunburst', name: 'GPT Image 2.6 Sunburst (detailed)' },
  { id: 'gpt-image-2.6-flare', name: 'GPT Image 2.6 Flare (fast)' },
];

// ---------- Preferences (not secret) ----------

export interface AIPrefs {
  provider: Provider;
  claudeModel: string;
  openaiModel: string;
  imageModel: string;
  /** Church name and context given to the assistant so results fit the congregation. */
  churchName: string;
  churchNotes: string;
}

const PREFS_KEY = 'sanctuary-ai-prefs-v1';
const DEFAULT_PREFS: AIPrefs = {
  provider: 'anthropic',
  claudeModel: 'claude-opus-5-5',
  openaiModel: 'gpt-6.2-sol',
  imageModel: 'gpt-image-2.6-sunburst',
  churchName: '',
  churchNotes: '',
};

let prefs: AIPrefs = loadPrefs();
const prefListeners = new Set<() => void>();

function loadPrefs(): AIPrefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function getPrefs() {
  return prefs;
}

export function setPrefs(p: Partial<AIPrefs>) {
  prefs = { ...prefs, ...p };
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  prefListeners.forEach((l) => l());
}

export function usePrefs(): AIPrefs {
  return useSyncExternalStore(
    (cb) => {
      prefListeners.add(cb);
      return () => prefListeners.delete(cb);
    },
    () => prefs,
  );
}

// ---------- Keys ----------

const WEB_KEYS = 'sanctuary-ai-keys-v1';
const keyListeners = new Set<() => void>();

function webKeys(): Partial<Record<Provider, string>> {
  try {
    return JSON.parse(localStorage.getItem(WEB_KEYS) || '{}');
  } catch {
    return {};
  }
}

export async function getKeyStatus(): Promise<KeyStatus> {
  if (window.spAI) return window.spAI.keys();
  const k = webKeys();
  const st = (v?: string) => (v ? { saved: true, hint: v.slice(-4) } : { saved: false, hint: '' });
  return { anthropic: st(k.anthropic), openai: st(k.openai), secure: false };
}

export async function saveKey(provider: Provider, key: string): Promise<KeyStatus> {
  const clean = key.trim();
  let res: KeyStatus;
  if (window.spAI) res = await window.spAI.setKey(provider, clean);
  else {
    const k = webKeys();
    if (clean) k[provider] = clean;
    else delete k[provider];
    localStorage.setItem(WEB_KEYS, JSON.stringify(k));
    res = await getKeyStatus();
  }
  keyListeners.forEach((l) => l());
  return res;
}

export function useKeyStatus() {
  const [st, setSt] = useState<KeyStatus | null>(null);
  useEffect(() => {
    const load = () => void getKeyStatus().then(setSt);
    load();
    keyListeners.add(load);
    return () => void keyListeners.delete(load);
  }, []);
  return st;
}

/** Which provider to use: the preferred one if it has a key, otherwise whichever has a key. */
export function activeProvider(st: KeyStatus | null, p: AIPrefs = prefs): Provider | null {
  if (!st) return null;
  if (st[p.provider].saved) return p.provider;
  if (st.anthropic.saved) return 'anthropic';
  if (st.openai.saved) return 'openai';
  return null;
}

export function modelFor(provider: Provider, p: AIPrefs = prefs) {
  return provider === 'openai' ? p.openaiModel : p.claudeModel;
}

// ---------- Calls ----------

export class AIError extends Error {}

async function webRun(req: AIRequest): Promise<string> {
  const key = webKeys()[req.provider];
  if (!key) throw new AIError(req.provider === 'openai' ? 'No OpenAI key saved. Add one in AI settings.' : 'No Claude key saved. Add one in AI settings.');
  try {
    if (req.provider === 'openai') {
      const { default: OpenAI } = await import('openai');
      const client = new OpenAI({ apiKey: key, dangerouslyAllowBrowser: true });
      const res = await client.responses.create({
        model: req.model,
        instructions: req.system,
        input: req.prompt,
        ...(req.schema ? { text: { format: { type: 'json_schema' as const, name: 'result', schema: req.schema, strict: true } } } : {}),
      });
      return res.output_text;
    }
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    const res = await client.beta.messages.create({
      model: req.model,
      max_tokens: 16000,
      system: req.system,
      messages: [{ role: 'user', content: req.prompt }],
      output_config: { effort: req.effort ?? 'medium', ...(req.schema ? { format: { type: 'json_schema' as const, schema: req.schema } } : {}) },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
    if (res.stop_reason === 'refusal') throw new AIError('Claude declined this request. Try rewording it.');
    if (res.stop_reason === 'max_tokens') throw new AIError('The answer was too long and got cut off. Ask for something shorter.');
    return res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  } catch (e) {
    if (e instanceof AIError) throw e;
    const status = (e as { status?: number }).status;
    if (status === 401) throw new AIError('The API key was rejected. Check it in AI settings.');
    if (status === 404) throw new AIError('That model was not found. Pick another model in AI settings.');
    if (status === 429) throw new AIError('Rate limit or credit limit reached. Wait a moment, or check your account billing.');
    throw new AIError(String((e as Error).message || e).split('\n')[0]);
  }
}

export async function runText(req: AIRequest): Promise<string> {
  if (window.spAI) {
    const r = await window.spAI.run(req);
    if (!r.ok) throw new AIError(r.error);
    return r.text;
  }
  return webRun(req);
}

/** Run a request that must come back as JSON matching `schema`. */
export async function runJSON<T>(req: AIRequest & { schema: Record<string, unknown> }): Promise<T> {
  const text = await runText(req);
  return parseJSONLoose<T>(text);
}

/** Parse JSON even if the model wrapped it in a code fence or added a sentence around it. */
export function parseJSONLoose<T>(text: string): T {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(t) as T;
  } catch {
    const start = t.search(/[[{]/);
    const end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(t.slice(start, end + 1)) as T;
      } catch {
        /* fall through */
      }
    }
    throw new AIError('The assistant answered in an unexpected format. Try again.');
  }
}

/** Generate a picture (OpenAI image models only). Returns a data: URL. */
export async function generateImage(prompt: string, size = '1536x1024'): Promise<string> {
  const model = prefs.imageModel;
  if (window.spAI) {
    const r = await window.spAI.image({ model, prompt, size });
    if (!r.ok) throw new AIError(r.error);
    return r.dataUrl;
  }
  const key = webKeys().openai;
  if (!key) throw new AIError('Picture generation needs an OpenAI key. Add one in AI settings.');
  const { default: OpenAI } = await import('openai');
  const client = new OpenAI({ apiKey: key, dangerouslyAllowBrowser: true });
  try {
    const res = await client.images.generate({ model, prompt, size, n: 1 });
    const b64 = res.data?.[0]?.b64_json;
    if (!b64) throw new AIError('No picture came back. Try a different description.');
    return `data:image/png;base64,${b64}`;
  } catch (e) {
    if (e instanceof AIError) throw e;
    throw new AIError(String((e as Error).message || e).split('\n')[0]);
  }
}

/** One raw agent step (Claude Messages API or OpenAI Responses API). Tools run in the control window. */
export async function callAgentStep<T>(provider: Provider, body: Record<string, unknown>): Promise<T> {
  if (window.spAI) {
    const r = await window.spAI.call({ provider, body });
    if (!r.ok) throw new AIError(r.error);
    return r.data as T;
  }
  const key = webKeys()[provider];
  if (!key) throw new AIError(provider === 'openai' ? 'No OpenAI key saved. Add one in AI settings.' : 'No Claude key saved. Add one in AI settings.');
  try {
    if (provider === 'openai') {
      const { default: OpenAI } = await import('openai');
      const client = new OpenAI({ apiKey: key, dangerouslyAllowBrowser: true });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (await client.responses.create({ ...(body as any), stream: false })) as T;
    }
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (await client.beta.messages.create({ ...(body as any), stream: false, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })) as T;
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 401) throw new AIError('The API key was rejected. Check it in AI settings.');
    if (status === 404) throw new AIError('That model was not found. Pick another model in AI settings.');
    if (status === 429) throw new AIError('Rate limit or credit limit reached. Wait a moment, or check your account billing.');
    if (status && status >= 500) throw new AIError('The AI service is busy right now. Try again in a moment.');
    throw new AIError(String((e as Error).message || e).split('\n')[0]);
  }
}
