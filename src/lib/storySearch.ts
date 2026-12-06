import { STORIES } from './stories';
import { parseReference } from './refparser';
import type { BibleRef } from '../types';

const NUMBERS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12',
  first: '1', second: '2', third: '3', hundred: '100', thousand: '1000', forty: '40', fifty: '50', seventy: '70',
};
const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'on', 'to', 'for', 'with', 'is', 'at', 'by', 'from', 'story', 'parable', 'about', 'jesus']);

function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => NUMBERS[w] ?? w)
    .map((w) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
}

/** Edit distance, capped: returns up to max+1. */
function dist(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

function wordScore(q: string, w: string) {
  if (q === w) return 1;
  if (q.length >= 4 && w.startsWith(q)) return 0.85;
  const max = q.length <= 4 ? 1 : 2;
  const d = dist(q, w, max);
  return d <= max ? 0.75 - d * 0.1 : 0;
}

const INDEX = STORIES.map(([title, aliases, ref]) => {
  const parsed = parseReference(ref);
  return {
    title,
    refText: ref,
    ref: parsed?.ref as BibleRef,
    titleWords: words(title).filter((w) => !STOP.has(w)),
    phrases: [title, ...aliases.split(',')].map((p) => words(p).filter((w) => !STOP.has(w))),
  };
}).filter((s) => s.ref);

export interface StoryHit {
  title: string;
  refText: string;
  ref: BibleRef;
  score: number;
}

/** Finds stories by name, forgiving typos and "10" vs "ten". */
export function searchStories(query: string, limit = 12): StoryHit[] {
  const q = words(query).filter((w) => !STOP.has(w));
  if (!q.length) return [];
  const hits: StoryHit[] = [];
  for (const s of INDEX) {
    let best = 0;
    for (const p of s.phrases) {
      if (!p.length) continue;
      let sum = 0;
      for (const qw of q) sum += Math.max(0, ...p.map((w) => wordScore(qw, w)));
      // Reward covering the query and covering the phrase.
      const cover = sum / q.length;
      const fit = Math.min(1, sum / p.length);
      best = Math.max(best, cover * 0.75 + fit * 0.25);
    }
    if (best >= 0.55) hits.push({ title: s.title, refText: s.refText, ref: s.ref, score: best });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
