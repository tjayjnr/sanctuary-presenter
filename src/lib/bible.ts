import type { BibleRef } from '../types';
import { BIBLE_STORE, getFile } from './webmedia';

export interface BookInfo {
  name: string;
  short: string;
  /** Extra names/abbreviations, lower-case, without the leading number. */
  aliases: string[];
  /** 1, 2 or 3 for numbered books (1 John etc). */
  num?: number;
  base?: string;
}

const B = (name: string, short: string, aliases: string[] = []): BookInfo => {
  const m = name.match(/^([123]) (.+)$/);
  return { name, short, aliases, num: m ? Number(m[1]) : undefined, base: m ? m[2].toLowerCase() : undefined };
};

export const BOOKS: BookInfo[] = [
  B('Genesis', 'Gen', ['gen', 'ge', 'gn']),
  B('Exodus', 'Exod', ['exo', 'ex', 'exod']),
  B('Leviticus', 'Lev', ['lev', 'le', 'lv']),
  B('Numbers', 'Num', ['num', 'nu', 'nm', 'numb']),
  B('Deuteronomy', 'Deut', ['deut', 'de', 'dt', 'deu', 'duet', 'deuteronomies']),
  B('Joshua', 'Josh', ['josh', 'jos', 'jsh']),
  B('Judges', 'Judg', ['judg', 'jdg', 'jg', 'jdgs', 'judge']),
  B('Ruth', 'Ruth', ['rth', 'ru']),
  B('1 Samuel', '1 Sam', ['sam', 'sa', 'sm', 'samuel']),
  B('2 Samuel', '2 Sam', ['sam', 'sa', 'sm', 'samuel']),
  B('1 Kings', '1 Kgs', ['kgs', 'ki', 'kin', 'king', 'kings']),
  B('2 Kings', '2 Kgs', ['kgs', 'ki', 'kin', 'king', 'kings']),
  B('1 Chronicles', '1 Chr', ['chr', 'ch', 'chron', 'chronicle', 'chronicles']),
  B('2 Chronicles', '2 Chr', ['chr', 'ch', 'chron', 'chronicle', 'chronicles']),
  B('Ezra', 'Ezra', ['ezr', 'ez']),
  B('Nehemiah', 'Neh', ['neh', 'ne']),
  B('Esther', 'Esth', ['esth', 'est', 'es']),
  B('Job', 'Job', ['jb']),
  B('Psalms', 'Ps', ['psalm', 'ps', 'psa', 'pss', 'psalter', 'psm', 'pslm']),
  B('Proverbs', 'Prov', ['prov', 'pro', 'prv', 'pr', 'proverb']),
  B('Ecclesiastes', 'Eccl', ['eccl', 'ecc', 'ec', 'eccles', 'qoh', 'ecclesiastics']),
  B('Song of Solomon', 'Song', ['song', 'songs', 'song of songs', 'sos', 'ss', 'canticles', 'songs of solomon', 'song of sol']),
  B('Isaiah', 'Isa', ['isa', 'is', 'isiah', 'isaih']),
  B('Jeremiah', 'Jer', ['jer', 'je', 'jr']),
  B('Lamentations', 'Lam', ['lam', 'la', 'lamentation']),
  B('Ezekiel', 'Ezek', ['ezek', 'eze', 'ezk']),
  B('Daniel', 'Dan', ['dan', 'da', 'dn']),
  B('Hosea', 'Hos', ['hos', 'ho']),
  B('Joel', 'Joel', ['jl', 'joe']),
  B('Amos', 'Amos', ['am', 'amo']),
  B('Obadiah', 'Obad', ['obad', 'ob', 'oba']),
  B('Jonah', 'Jonah', ['jnh', 'jon']),
  B('Micah', 'Mic', ['mic', 'mc']),
  B('Nahum', 'Nah', ['nah', 'na']),
  B('Habakkuk', 'Hab', ['hab', 'hb', 'habakuk']),
  B('Zephaniah', 'Zeph', ['zeph', 'zep', 'zp']),
  B('Haggai', 'Hag', ['hag', 'hg']),
  B('Zechariah', 'Zech', ['zech', 'zec', 'zc']),
  B('Malachi', 'Mal', ['mal', 'ml']),
  B('Matthew', 'Matt', ['matt', 'mat', 'mt']),
  B('Mark', 'Mark', ['mrk', 'mk', 'mr']),
  B('Luke', 'Luke', ['luk', 'lk']),
  B('John', 'John', ['jn', 'jhn', 'joh']),
  B('Acts', 'Acts', ['act', 'ac', 'acts of the apostles']),
  B('Romans', 'Rom', ['rom', 'ro', 'rm', 'roman']),
  B('1 Corinthians', '1 Cor', ['cor', 'co', 'corinthians', 'corinthian']),
  B('2 Corinthians', '2 Cor', ['cor', 'co', 'corinthians', 'corinthian']),
  B('Galatians', 'Gal', ['gal', 'ga', 'galatian']),
  B('Ephesians', 'Eph', ['eph', 'ephes', 'ephesian']),
  B('Philippians', 'Phil', ['phil', 'php', 'pp', 'philippian', 'phillipians']),
  B('Colossians', 'Col', ['col', 'colossian']),
  B('1 Thessalonians', '1 Thess', ['thess', 'th', 'thes', 'thessalonians', 'thessalonian']),
  B('2 Thessalonians', '2 Thess', ['thess', 'th', 'thes', 'thessalonians', 'thessalonian']),
  B('1 Timothy', '1 Tim', ['tim', 'ti', 'timothy']),
  B('2 Timothy', '2 Tim', ['tim', 'ti', 'timothy']),
  B('Titus', 'Titus', ['tit', 'ti']),
  B('Philemon', 'Phlm', ['philem', 'phm', 'phlm']),
  B('Hebrews', 'Heb', ['heb', 'hebrew']),
  B('James', 'Jas', ['jas', 'jm', 'jam']),
  B('1 Peter', '1 Pet', ['pet', 'pe', 'pt', 'peter']),
  B('2 Peter', '2 Pet', ['pet', 'pe', 'pt', 'peter']),
  B('1 John', '1 John', ['john', 'jn', 'jhn', 'joh']),
  B('2 John', '2 John', ['john', 'jn', 'jhn', 'joh']),
  B('3 John', '3 John', ['john', 'jn', 'jhn', 'joh']),
  B('Jude', 'Jude', ['jud', 'jd']),
  B('Revelation', 'Rev', ['rev', 're', 'revelations', 'revelation of john', 'apocalypse']),
];

export type BibleData = { id: string; name: string; short?: string; books: string[][][] };

const cache = new Map<string, Promise<BibleData>>();

export function loadBible(id: string): Promise<BibleData> {
  if (!cache.has(id)) {
    const p = id === 'ESV'
      ? import('./esv').then((m) => m.esvBible())
      : id.startsWith('ao-')
      ? loadInstalled(id)
      : fetch(`${import.meta.env.BASE_URL}bibles/${id}.json`).then((r) => {
          if (!r.ok) throw new Error(`Could not load Bible ${id}`);
          return r.json();
        });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return cache.get(id)!;
}

export async function loadManifest(): Promise<{ id: string; name: string }[]> {
  const r = await fetch(`${import.meta.env.BASE_URL}bibles/manifest.json`);
  return r.json();
}

export function formatRef(ref: BibleRef): string {
  const b = BOOKS[ref.book].name;
  const v = ref.verseEnd > ref.verseStart ? `${ref.verseStart}-${ref.verseEnd}` : `${ref.verseStart}`;
  return `${b} ${ref.chapter}:${v}`;
}

/** Clamp a reference against a loaded Bible; returns null if the chapter/verse does not exist. */
export function validateRef(bible: BibleData, ref: BibleRef): BibleRef | null {
  const chapters = bible.books[ref.book];
  if (!chapters) return null;
  const verses = chapters[ref.chapter - 1];
  if (!verses) return null;
  if (ref.verseStart < 1 || ref.verseStart > verses.length) return null;
  return { ...ref, verseEnd: Math.min(Math.max(ref.verseEnd, ref.verseStart), verses.length) };
}

export function getVerses(bible: BibleData, ref: BibleRef): { n: number; text: string }[] {
  const verses = bible.books[ref.book]?.[ref.chapter - 1] ?? [];
  const out: { n: number; text: string }[] = [];
  for (let n = ref.verseStart; n <= ref.verseEnd && n <= verses.length; n++) out.push({ n, text: verses[n - 1] });
  return out;
}

export function searchBible(bible: BibleData, query: string, limit = 200) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results: { ref: BibleRef; text: string }[] = [];
  if (!words.length) return results;
  bible.books.forEach((chapters, b) =>
    chapters.forEach((verses, c) =>
      verses.forEach((text, v) => {
        if (results.length >= limit) return;
        const t = text.toLowerCase();
        if (words.every((w) => t.includes(w))) results.push({ ref: { book: b, chapter: c + 1, verseStart: v + 1, verseEnd: v + 1 }, text });
      }),
    ),
  );
  return results;
}

/** Bibles downloaded from the online library are stored on this computer (desktop) or in the browser (web). */
async function loadInstalled(id: string): Promise<BibleData> {
  const text = window.sp ? await window.sp.loadBible(id) : await getFile<string>(id, BIBLE_STORE);
  if (!text) throw new Error(`${id} is not downloaded`);
  return JSON.parse(text);
}

export function forgetBible(id: string) {
  cache.delete(id);
}
