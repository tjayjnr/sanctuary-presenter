// Extra scripture data loaded on demand: cross references (OpenBible.info, CC-BY) and words of Jesus (from the KJV).
import type { BibleRef } from '../types';

type Ranges = [number, number][];
interface RedLetter {
  kjv: Record<string, Ranges>;
  whole: string[];
}

let redLetter: RedLetter | null = null;
let redWhole: Set<string> | null = null;
let redPromise: Promise<void> | null = null;
let xrefs: Record<string, string> | null = null;
let xrefPromise: Promise<Record<string, string>> | null = null;

export function loadRedLetter(): Promise<void> {
  redPromise ??= fetch('data/redletter.json')
    .then((r) => r.json())
    .then((d: RedLetter) => {
      redLetter = d;
      redWhole = new Set(d.whole);
    })
    .catch(() => {
      redPromise = null;
    });
  return redPromise;
}

/** Character ranges of the words of Jesus in one verse, or null. KJV has exact ranges; other versions colour verses that are entirely His words. */
export function redRanges(version: string, book: number, chapter: number, verse: number, text: string): Ranges | null {
  if (!redLetter || book < 39) return null;
  const key = `${book}.${chapter}.${verse}`;
  if (version === 'KJV') return redLetter.kjv[key] ?? null;
  return redWhole!.has(key) ? [[0, text.length]] : null;
}

export function loadCrossRefs(): Promise<Record<string, string>> {
  if (xrefs) return Promise.resolve(xrefs);
  xrefPromise ??= fetch('data/crossrefs.json')
    .then((r) => r.json())
    .then((d) => (xrefs = d))
    .catch((e) => {
      xrefPromise = null;
      throw e;
    });
  return xrefPromise;
}

/** Related verses for a verse, best first. */
export function crossRefsFor(data: Record<string, string>, book: number, chapter: number, verse: number): BibleRef[] {
  const s = data[`${book}.${chapter}.${verse}`];
  if (!s) return [];
  return s.split(' ').map((x) => {
    const [a, end] = x.split('-');
    const [b, c, v] = a.split('.').map(Number);
    return { book: b, chapter: c, verseStart: v, verseEnd: end ? Number(end) : v };
  });
}
