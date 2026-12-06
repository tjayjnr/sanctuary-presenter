// Online Bible library: 1,500+ openly available translations in 1,100+ languages from the
// Free Use Bible API (bible.helloao.org). Each translation is downloaded once and then works offline.
import type { InstalledBible } from '../types';
import type { BibleData } from './bible';
import { BIBLE_STORE, deleteFile, putFile } from './webmedia';

const API = 'https://bible.helloao.org/api';

export interface CatalogEntry {
  id: string;
  name: string;
  englishName: string;
  shortName: string;
  language: string;
  languageName: string;
  languageEnglishName: string;
  textDirection: 'ltr' | 'rtl';
  licenseUrl: string;
  numberOfBooks: number;
  license?: { publicDomain?: boolean; commercialUse?: boolean; derivatives?: boolean; attribution?: boolean };
  licenseNotes?: string;
}

/** Standard book codes in our 66-book order. */
export const USFM = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');

async function getText(url: string) {
  if (window.sp) return window.sp.getText(url);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Download failed (${r.status})`);
  return r.text();
}

let catalog: Promise<CatalogEntry[]> | null = null;
export function fetchCatalog(): Promise<CatalogEntry[]> {
  if (!catalog) {
    catalog = getText(`${API}/available_translations.json`).then((t) => JSON.parse(t).translations as CatalogEntry[]);
    catalog.catch(() => (catalog = null));
  }
  return catalog;
}

export function licenseLabel(t: CatalogEntry): { label: string; kind: 'pd' | 'open' | 'check' } {
  if (t.license?.publicDomain) return { label: 'Public domain', kind: 'pd' };
  if (t.license && t.license.derivatives !== undefined) return { label: 'Free to use', kind: 'open' };
  return { label: 'Check licence', kind: 'check' };
}

type SimpleVerse = { type: string; number?: number; text?: string };
type SimpleComplete = {
  translation: { shortName: string; name: string };
  books: { id: string; chapters: { chapter: { number: number; content: SimpleVerse[] } }[] }[];
};

/** Converts the API's complete translation into our compact book/chapter/verse arrays. */
export function convertComplete(id: string, data: SimpleComplete): BibleData {
  const books: string[][][] = USFM.map(() => []);
  for (const b of data.books) {
    const idx = USFM.indexOf(b.id);
    if (idx < 0) continue; // apocrypha and other extra books are skipped for now
    for (const ch of b.chapters) {
      const verses: string[] = [];
      for (const item of ch.chapter.content) {
        if (item.type === 'verse' && item.number) verses[item.number - 1] = (verses[item.number - 1] ? verses[item.number - 1] + ' ' : '') + (item.text ?? '').trim();
      }
      for (let i = 0; i < verses.length; i++) if (verses[i] === undefined) verses[i] = '';
      books[idx][ch.chapter.number - 1] = verses;
    }
    for (let i = 0; i < books[idx].length; i++) if (!books[idx][i]) books[idx][i] = [];
  }
  return { id, name: data.translation.name, short: data.translation.shortName, books };
}

export async function downloadTranslation(t: CatalogEntry): Promise<InstalledBible> {
  const id = `ao-${t.id}`;
  const raw = await getText(`${API}/${encodeURIComponent(t.id)}/complete.simple.json`);
  const bible = convertComplete(id, JSON.parse(raw));
  const json = JSON.stringify(bible);
  if (window.sp) await window.sp.saveBible(id, json);
  else await putFile(id, json, BIBLE_STORE);
  return {
    id,
    short: t.shortName || t.id,
    name: t.englishName || t.name,
    language: t.languageEnglishName || t.language,
    license: licenseLabel(t).label,
    licenseUrl: t.licenseUrl,
    books: bible.books.filter((b) => b.length).length,
  };
}

export async function removeTranslation(id: string) {
  if (window.sp) await window.sp.deleteBible(id);
  else await deleteFile(id, BIBLE_STORE);
}
