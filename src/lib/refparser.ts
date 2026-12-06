// Scripture reference parsing for typed input ("jn 3:16-18") and for detecting references
// in spoken/transcribed sermon text ("turn with me to first Corinthians thirteen verse four").
import type { BibleRef } from '../types';
import { BOOKS } from './bible';

export interface FoundRef {
  ref: BibleRef;
  /** True when only a chapter was given ("Psalm 23"). verseEnd is then 999 until validated. */
  wholeChapter: boolean;
  /** Character position of the match in the normalised text. */
  index: number;
  /** The matched words, for display. */
  match: string;
}

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const ORDINAL_PREFIX: Record<string, number> = {
  first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, i: 1, ii: 2, iii: 3,
};

type Tok = { t: string; i: number; e: number };

function tokenize(text: string): Tok[] {
  const toks: Tok[] = [];
  const re = /[a-z]+|\d+|[:\-–—.,;]/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) toks.push({ t: m[0].toLowerCase().replace(/[–—]/, '-'), i: m.index, e: m.index + m[0].length });
  return toks;
}

/** Turns spelled-out numbers into digits, keeping separate numbers apart ("three sixteen" stays 3, 16). */
function wordsToNumbers(toks: Tok[]): Tok[] {
  const out: Tok[] = [];
  let k = 0;
  while (k < toks.length) {
    const w = toks[k].t;
    const start = toks[k].i;
    let val: number | null = null;
    let j = k;
    const takeUnder100 = (pos: number): [number, number] | null => {
      const a = toks[pos]?.t;
      if (a === undefined) return null;
      if (a in TENS) {
        const b = toks[pos + 1]?.t;
        if (b !== undefined && b in UNITS && UNITS[b] > 0 && UNITS[b] < 10) return [TENS[a] + UNITS[b], pos + 2];
        return [TENS[a], pos + 1];
      }
      if (a in UNITS) return [UNITS[a], pos + 1];
      return null;
    };
    if (w === 'a' && toks[k + 1]?.t === 'hundred') {
      val = 100;
      j = k + 2;
    } else {
      const first = takeUnder100(k);
      if (first) {
        [val, j] = first;
        if (toks[j]?.t === 'hundred' && val < 10) {
          val = val * 100;
          j++;
        }
      }
    }
    if (val !== null && val >= 100) {
      // "one hundred (and) nineteen"
      let p = j;
      if (toks[p]?.t === 'and') p++;
      const rest = takeUnder100(p);
      if (rest) {
        val += rest[0];
        j = rest[1];
      }
    }
    if (val === null) {
      out.push(toks[k]);
      k++;
    } else {
      out.push({ t: String(val), i: start, e: toks[j - 1].e });
      k = j;
    }
  }
  return out;
}

interface BookPhrase {
  words: string[];
  book: number;
  strict: boolean; // safe to use when detecting in free speech
}

function buildPhrases(): BookPhrase[] {
  const list: BookPhrase[] = [];
  const add = (phrase: string, book: number, strict: boolean) =>
    list.push({ words: phrase.toLowerCase().split(/\s+/), book, strict });
  BOOKS.forEach((b, idx) => {
    const fullBase = b.num ? b.base! : b.name.toLowerCase();
    const names = new Set<string>([fullBase, ...b.aliases]);
    for (const n of names) {
      // Full names and multi-letter spoken variants are "strict"; abbreviations are typed-only.
      const strict = n === fullBase || n.length >= 5 || /\s/.test(n) || ['job', 'joel', 'amos', 'ruth', 'mark', 'luke', 'john', 'acts', 'jude', 'ezra'].includes(n);
      if (b.num) {
        add(`${b.num} ${n}`, idx, strict);
        for (const [word, num] of Object.entries(ORDINAL_PREFIX)) if (num === b.num) add(`${word} ${n}`, idx, strict && word.length > 1);
      } else {
        add(n, idx, strict);
      }
    }
  });
  // Longest phrases first so "1 john" wins over "john" and "song of songs" over "song".
  return list.sort((a, b) => b.words.length - a.words.length);
}
const PHRASES = buildPhrases();

const VERSE_WORDS = new Set(['verse', 'verses', 'v', 'vs', 'vv', 'vers']);
const RANGE_WORDS = new Set(['-', 'to', 'through', 'thru', 'till', 'until']);

function isNum(t?: Tok) {
  return !!t && /^\d+$/.test(t.t);
}

function matchBook(toks: Tok[], k: number, strict: boolean): { book: number; len: number } | null {
  for (const p of PHRASES) {
    if (strict && !p.strict) continue;
    let ok = true;
    for (let w = 0; w < p.words.length; w++) {
      if (toks[k + w]?.t !== p.words[w]) {
        ok = false;
        break;
      }
    }
    if (ok) return { book: p.book, len: p.words.length };
  }
  return null;
}

function normalise(text: string) {
  return text
    .replace(/(\d)([a-z])/gi, '$1 $2') // "1john" -> "1 john"
    .replace(/(\d)(st|nd|rd|th)\b/gi, '$1$2');
}

/** Read chapter/verse numbers after a book name. Returns tokens consumed or null. */
function readNumbers(toks: Tok[], k: number, strict: boolean) {
  let p = k;
  if (toks[p]?.t === 'chapter' || toks[p]?.t === 'chapters' || toks[p]?.t === 'ch') p++;
  if (!isNum(toks[p])) return null;
  const chapter = Number(toks[p].t);
  p++;
  let verseStart = 0;
  let verseEnd = 0;
  const sep = toks[p]?.t;
  if ((sep === ':' || sep === '.' || (!strict && sep === ',')) && isNum(toks[p + 1])) {
    verseStart = Number(toks[p + 1].t);
    p += 2;
  } else if (sep && VERSE_WORDS.has(sep) && isNum(toks[p + 1])) {
    verseStart = Number(toks[p + 1].t);
    p += 2;
  } else if (sep === ',' && toks[p + 1] && VERSE_WORDS.has(toks[p + 1].t) && isNum(toks[p + 2])) {
    verseStart = Number(toks[p + 2].t);
    p += 3;
  } else if (isNum(toks[p])) {
    // Spoken "john three sixteen"
    verseStart = Number(toks[p].t);
    p++;
  }
  if (verseStart) {
    const r = toks[p]?.t;
    if (r && (RANGE_WORDS.has(r) || r === 'and') && isNum(toks[p + 1])) {
      const end = Number(toks[p + 1].t);
      if (end >= verseStart) {
        verseEnd = end;
        p += 2;
      }
    } else if (r && RANGE_WORDS.has(r) && toks[p + 1] && VERSE_WORDS.has(toks[p + 1].t) && isNum(toks[p + 2])) {
      const end = Number(toks[p + 2].t);
      if (end >= verseStart) {
        verseEnd = end;
        p += 3;
      }
    }
  }
  if (chapter < 1 || chapter > 150) return null;
  return { chapter, verseStart, verseEnd: verseEnd || verseStart, used: p - k };
}

/**
 * Finds every scripture reference in a block of text.
 * strict=true is for sermon transcripts: only full book names, and a chapter number is required.
 * `context` lets a bare "verse 17" refer to the chapter mentioned before it.
 */
export function findReferences(text: string, opts: { strict?: boolean; context?: BibleRef | null } = {}): FoundRef[] {
  const strict = opts.strict ?? true;
  text = normalise(text);
  const toks = wordsToNumbers(tokenize(text));
  const found: FoundRef[] = [];
  let last: BibleRef | null = opts.context ?? null;
  for (let k = 0; k < toks.length; k++) {
    const bm = matchBook(toks, k, strict);
    if (bm) {
      const nums = readNumbers(toks, k + bm.len, strict);
      if (nums) {
        const ref: BibleRef = { book: bm.book, chapter: nums.chapter, verseStart: nums.verseStart || 1, verseEnd: nums.verseStart ? nums.verseEnd : 999 };
        const endTok = toks[k + bm.len + nums.used - 1];
        found.push({
          ref,
          wholeChapter: !nums.verseStart,
          index: toks[k].i,
          match: text.slice(toks[k].i, endTok.e),
        });
        last = ref;
        k += bm.len + nums.used - 1;
        continue;
      }
    }
    // Follow-ups like "now look at verse 17" use the last book and chapter.
    if (last && VERSE_WORDS.has(toks[k].t) && toks[k].t !== 'v' && isNum(toks[k + 1])) {
      const vs = Number(toks[k + 1].t);
      let ve = vs;
      let used = 2;
      const r = toks[k + 2]?.t;
      if (r && (RANGE_WORDS.has(r) || r === 'and') && isNum(toks[k + 3]) && Number(toks[k + 3].t) >= vs) {
        ve = Number(toks[k + 3].t);
        used = 4;
      }
      const ref: BibleRef = { book: last.book, chapter: last.chapter, verseStart: vs, verseEnd: ve };
      const endTok = toks[k + used - 1];
      found.push({ ref, wholeChapter: false, index: toks[k].i, match: text.slice(toks[k].i, endTok.e) });
      k += used - 1;
    }
  }
  return found;
}

/** Parses what an operator types in the search box. Lenient: abbreviations allowed, book alone = chapter 1. */
export function parseReference(input: string): FoundRef | null {
  const hits = findReferences(input, { strict: false });
  if (hits.length) return hits[0];
  const toks = wordsToNumbers(tokenize(normalise(input)));
  const bm = toks.length ? matchBook(toks, 0, false) : null;
  if (bm && bm.len === toks.length) {
    return { ref: { book: bm.book, chapter: 1, verseStart: 1, verseEnd: 999 }, wholeChapter: true, index: 0, match: input };
  }
  return null;
}

/** Book name suggestions for autocomplete. */
export function suggestBooks(prefix: string): number[] {
  const p = prefix.trim().toLowerCase();
  if (!p) return [];
  return BOOKS.map((b, i) => ({ b, i }))
    .filter(({ b }) => b.name.toLowerCase().startsWith(p) || b.name.toLowerCase().replace(/^\d /, '').startsWith(p))
    .map(({ i }) => i)
    .slice(0, 8);
}
