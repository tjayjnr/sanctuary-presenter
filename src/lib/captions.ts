// Live captions: what is being said (and its translation), shared between the panel and the live state.
import { useSyncExternalStore } from 'react';
import type { Captions } from '../types';

let cur: Captions | null = null;
const subs = new Set<() => void>();

export function setCaptions(c: Captions | null) {
  cur = c;
  subs.forEach((f) => f());
}
export function getCaptions() {
  return cur;
}
export function useCaptions() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => cur,
  );
}

/** The tail of a caption stream that fits on screen: the last couple of lines' worth of text. */
export function captionTail(parts: string[], max = 150) {
  let out = '';
  for (let i = parts.length - 1; i >= 0; i--) {
    const next = parts[i].trim() + (out ? ' ' + out : '');
    if (next.length > max) {
      if (!out) return '…' + next.slice(next.length - max).replace(/^\S*\s/, '');
      break;
    }
    out = next;
  }
  return out;
}

export const CAPTION_LANGS = ['French', 'Spanish', 'Portuguese', 'Twi', 'Ewe', 'Ga', 'Yoruba', 'Igbo', 'Hausa', 'Swahili', 'Amharic', 'Arabic', 'Chinese', 'Korean', 'Hindi', 'German', 'Russian', 'Haitian Creole', 'Tagalog', 'Vietnamese', 'English'];

export const SPOKEN_LANGS = [
  { code: 'en-US', name: 'English' },
  { code: 'fr-FR', name: 'French' },
  { code: 'es-ES', name: 'Spanish' },
  { code: 'pt-BR', name: 'Portuguese' },
  { code: 'sw-KE', name: 'Swahili' },
  { code: 'yo-NG', name: 'Yoruba' },
  { code: 'ha-NG', name: 'Hausa' },
  { code: 'ig-NG', name: 'Igbo' },
  { code: 'ak-GH', name: 'Twi' },
];
