// Library store: songs, themes, services, media and settings. Saved to disk (Electron) or localStorage (browser).
import { useSyncExternalStore } from 'react';
import type { Library } from '../types';
import { seedLibrary } from './seed';
import { getFile } from './webmedia';
import { uid } from './util';

let state: Library | null = null;
const listeners = new Set<() => void>();
let saveTimer: number | undefined;
const LS_KEY = 'sanctuary-library-v1';

export async function initStore(): Promise<Library> {
  let loaded: Library | null = null;
  try {
    loaded = window.sp ? await window.sp.loadStore() : JSON.parse(localStorage.getItem(LS_KEY) || 'null');
  } catch {
    loaded = null;
  }
  const seed = seedLibrary();
  state = loaded && loaded.version === 1 ? { ...seed, ...loaded, settings: { ...seed.settings, ...loaded.settings } } : seed;
  if (!state.services.length) state.services = seed.services;
  if (!state.services.some((s) => s.id === state!.currentServiceId)) state.currentServiceId = state.services[0].id;
  await mergeHymnal(state);
  if (!loaded) persist();
  if (!window.sp) {
    // Web version: media live in IndexedDB; give each one a fresh blob URL for this session.
    for (const m of state.media) {
      const blob = await getFile(m.id).catch(() => null);
      if (blob) m.url = URL.createObjectURL(blob);
    }
  }
  return state;
}

const HYMNAL_VERSION = 1;
/** Adds the bundled public-domain hymnal to the library once (skipping titles the church already has). */
async function mergeHymnal(lib: Library) {
  if ((lib.hymnalVersion ?? 0) >= HYMNAL_VERSION) return;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}songs/hymnal.json`);
    const data = (await r.json()) as { songs: { title: string; author: string; ccli: string; text: string; arrangement: string }[] };
    const key = (t: string) => t.toLowerCase().replace(/[^a-z]/g, '');
    const have = new Set(lib.songs.map((s) => key(s.title)));
    for (const h of data.songs) {
      if (have.has(key(h.title))) continue;
      lib.songs.push({ id: uid('song_'), title: h.title, author: h.author, copyright: 'Public Domain', ccli: h.ccli, key: '', text: h.text, arrangement: h.arrangement, linesPerSlide: 4, updatedAt: Date.now() });
    }
    lib.hymnalVersion = HYMNAL_VERSION;
    persist();
  } catch {
    // Offline or missing file: try again next start.
  }
}

function persist() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    if (!state) return;
    if (window.sp) window.sp.saveStore(state);
    else localStorage.setItem(LS_KEY, JSON.stringify(state));
  }, 400);
}

export function getLib(): Library {
  if (!state) throw new Error('store not ready');
  return state;
}

/** Apply a change. The callback receives a deep copy it may mutate freely. */
export function update(fn: (draft: Library) => void) {
  const draft = structuredClone(getLib());
  fn(draft);
  state = draft;
  persist();
  listeners.forEach((l) => l());
}

export function useLib(): Library {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state!,
  );
}

export function exportLibrary() {
  return JSON.stringify(getLib(), null, 2);
}

export function importLibrary(json: string) {
  const data = JSON.parse(json) as Library;
  if (data.version !== 1 || !Array.isArray(data.songs)) throw new Error('Not a Sanctuary Presenter library file');
  update((d) => Object.assign(d, data));
}
