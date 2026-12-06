// AI stem separation: split a song the church owns into vocals, drums, bass and other (keys,
// guitars, choir pads…) so the band can play along with, or without, any part.
// Runs on this computer with Meta's HT-Demucs model (MIT licence), downloaded once (about 170 MB).
import { getFile, putFile, deleteFile } from '../lib/webmedia';
import { uid } from '../lib/util';
import { estimateTempo, onsetEnvelope } from './tempo';

export const MODEL_URL = 'https://huggingface.co/timcsy/demucs-web-onnx/resolve/main/htdemucs_embedded.onnx';
const MODEL_CACHE = 'sanctuary-models';
export const SAMPLE_RATE = 44100;
export const STEM_NAMES = ['vocals', 'drums', 'bass', 'other'] as const;
export type StemName = (typeof STEM_NAMES)[number];
export const STEM_LABELS: Record<StemName, string> = { vocals: 'Vocals', drums: 'Drums', bass: 'Bass', other: 'Keys & other' };

export interface Multitrack {
  id: string;
  name: string;
  created: number;
  seconds: number;
  bpm?: number;
  key?: string;
  /** Where each stem is kept: a media:// address (Windows app) or a browser storage id. */
  stems: Record<StemName, string>;
}

const INDEX = 'sanctuary-multitracks';
export function listMultitracks(): Multitrack[] {
  try {
    return JSON.parse(localStorage.getItem(INDEX) || '[]');
  } catch {
    return [];
  }
}
function saveIndex(list: Multitrack[]) {
  localStorage.setItem(INDEX, JSON.stringify(list));
}
export function updateMultitrack(id: string, p: Partial<Multitrack>) {
  saveIndex(listMultitracks().map((m) => (m.id === id ? { ...m, ...p } : m)));
}

export async function modelCached() {
  try {
    const c = await caches.open(MODEL_CACHE);
    return !!(await c.match(MODEL_URL));
  } catch {
    return false;
  }
}

/** The model, from the cache or downloaded (with progress) and then cached. */
export async function getModel(onProgress: (done: number, total: number) => void): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(MODEL_CACHE);
    const hit = await cache.match(MODEL_URL);
    if (hit) return hit.arrayBuffer();
  } catch {
    cache = null;
  }
  let res: Response;
  try {
    res = await fetch(MODEL_URL);
  } catch {
    throw new Error('Could not download the AI model. Check the internet connection (or a firewall blocking huggingface.co) and try again. After the first download it works offline.');
  }
  if (!res.ok || !res.body) throw new Error(`Could not download the AI model (${res.status}). Check the internet connection and try again.`);
  const total = Number(res.headers.get('Content-Length')) || 172_000_000;
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let done = 0;
  for (;;) {
    const r = await reader.read();
    if (r.done) break;
    parts.push(r.value);
    done += r.value.length;
    onProgress(done, total);
  }
  const all = new Uint8Array(done);
  let o = 0;
  for (const p of parts) all.set(p, (o += p.length) - p.length);
  if (cache) await cache.put(MODEL_URL, new Response(all, { headers: { 'Content-Type': 'application/octet-stream' } })).catch(() => {});
  return all.buffer;
}

export async function removeModel() {
  await caches.delete(MODEL_CACHE).catch(() => {});
}

/** Decode any audio file to 44.1 kHz stereo. */
export async function decodeSong(file: Blob): Promise<{ left: Float32Array; right: Float32Array; seconds: number }> {
  const ctx = new OfflineAudioContext(2, 1, SAMPLE_RATE);
  const buf = await ctx.decodeAudioData(await file.arrayBuffer());
  const left = new Float32Array(buf.getChannelData(0));
  const right = new Float32Array(buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0));
  return { left, right, seconds: buf.duration };
}

/** 16-bit stereo WAV. */
export function encodeWav(left: Float32Array, right: Float32Array, rate = SAMPLE_RATE): Uint8Array<ArrayBuffer> {
  const n = left.length;
  const out = new Uint8Array(new ArrayBuffer(44 + n * 4));
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 4, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 4, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    v.setInt16(o, Math.max(-1, Math.min(1, left[i])) * 32767, true);
    v.setInt16(o + 2, Math.max(-1, Math.min(1, right[i])) * 32767, true);
    o += 4;
  }
  return out;
}

/** Tempo of a stem (best: drums), from its loudness 100 times a second. */
export function stemTempo(left: Float32Array, right: Float32Array, rate = SAMPLE_RATE): number | undefined {
  const hop = Math.round(rate / 100);
  const energy: number[] = [];
  // Use up to 60 seconds from the middle of the song.
  const len = Math.min(left.length, rate * 60);
  const start = Math.max(0, Math.floor((left.length - len) / 2));
  for (let i = start; i + hop <= start + len; i += hop) {
    let e = 0;
    for (let j = i; j < i + hop; j++) e += left[j] * left[j] + right[j] * right[j];
    energy.push(Math.sqrt(e / hop));
  }
  const r = estimateTempo(onsetEnvelope(energy), 100);
  return r && r.confidence > 0.1 ? Math.round(r.bpm) : undefined;
}

export type SplitEvent = { stage: 'download'; done: number; total: number } | { stage: 'decode' } | { stage: 'split'; value: number; note?: string } | { stage: 'save' };

/** Split a song into stems and keep them. */
export async function splitSong(file: File, name: string, on: (e: SplitEvent) => void, signal: { cancelled: boolean; worker?: Worker }): Promise<Multitrack> {
  const model = await getModel((done, total) => on({ stage: 'download', done, total }));
  if (signal.cancelled) throw new Error('Cancelled');
  on({ stage: 'decode' });
  const song = await decodeSong(file);
  if (song.seconds > 15 * 60) throw new Error('That recording is longer than 15 minutes. Split a single song.');
  on({ stage: 'split', value: 0 });
  const worker = new Worker(new URL('./stemWorker.ts', import.meta.url), { type: 'module' });
  signal.worker = worker;
  const stems = await new Promise<Record<StemName, { left: Float32Array; right: Float32Array }>>((resolve, reject) => {
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'progress') on({ stage: 'split', value: m.value });
      else if (m.type === 'status') on({ stage: 'split', value: 0, note: m.text });
      else if (m.type === 'done') resolve(m.stems);
      else if (m.type === 'error') {
        // A damaged download can't be read: forget it so the next try downloads it again.
        if (/protobuf|create a session|model/i.test(m.text)) void removeModel();
        reject(new Error(/protobuf/i.test(m.text) ? 'The AI model download was damaged. Try again to download it afresh.' : m.text));
      }
    };
    worker.onerror = (e) => reject(new Error(e.message || 'The splitter stopped'));
    worker.postMessage({ model, left: song.left, right: song.right }, [model, song.left.buffer, song.right.buffer]);
  }).finally(() => worker.terminate());
  if (signal.cancelled) throw new Error('Cancelled');
  on({ stage: 'save' });
  const id = uid('mt_');
  const refs = {} as Record<StemName, string>;
  for (const s of STEM_NAMES) {
    const wav = encodeWav(stems[s].left, stems[s].right);
    if (window.spPresent) refs[s] = await window.spPresent.saveBytes(`${name}-${s}.wav`, wav);
    else {
      const key = `${id}-${s}`;
      await putFile(key, new Blob([wav], { type: 'audio/wav' }));
      refs[s] = `idb:${key}`;
    }
  }
  const mt: Multitrack = { id, name, created: Date.now(), seconds: song.seconds, bpm: stemTempo(stems.drums.left, stems.drums.right), stems: refs };
  saveIndex([mt, ...listMultitracks()]);
  return mt;
}

/** Playable addresses for a multitrack's stems. */
export async function stemUrls(mt: Multitrack): Promise<Record<StemName, string>> {
  const out = {} as Record<StemName, string>;
  for (const s of STEM_NAMES) {
    const ref = mt.stems[s];
    if (ref.startsWith('idb:')) {
      const blob = await getFile(ref.slice(4));
      if (!blob) throw new Error('This multitrack is missing from browser storage');
      out[s] = URL.createObjectURL(blob);
    } else out[s] = ref;
  }
  return out;
}

export async function deleteMultitrack(mt: Multitrack) {
  for (const s of STEM_NAMES) {
    const ref = mt.stems[s];
    if (ref.startsWith('idb:')) await deleteFile(ref.slice(4));
    else await window.spPresent?.deleteMedia?.(ref).catch(() => {});
  }
  saveIndex(listMultitracks().filter((m) => m.id !== mt.id));
}
