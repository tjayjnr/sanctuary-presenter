// ESV through the Crossway ESV API with the church's own free key (api.esv.org).
// Chapters are fetched when needed and kept in memory only (the ESV terms limit how much may be stored).
import { BOOKS, loadBible, type BibleData } from './bible';

export const ESV_ID = 'ESV';
let esv: BibleData | null = null;
const loaded = new Map<string, Promise<void>>();

/** An ESV Bible shell with the KJV's verse counts; text arrives chapter by chapter. */
export async function esvBible(): Promise<BibleData> {
  if (esv) return esv;
  const kjv = await loadBible('KJV');
  esv = { id: ESV_ID, name: 'English Standard Version', short: 'ESV', books: kjv.books.map((b) => b.map((c) => c.map(() => ''))) };
  return esv;
}

export function parseEsvText(text: string): Map<number, string> {
  const out = new Map<number, string>();
  const parts = text.split(/\[(\d+)\]/);
  for (let i = 1; i < parts.length; i += 2) out.set(Number(parts[i]), parts[i + 1].replace(/\s+/g, ' ').trim());
  return out;
}

/** Makes sure a chapter's text is present. */
export function ensureEsvChapter(key: string, book: number, chapter: number): Promise<void> {
  const id = `${book}.${chapter}`;
  if (!key.trim()) return Promise.reject(new Error('Add your ESV key first (Bible tab, + button).'));
  if (!loaded.has(id)) {
    const p = (async () => {
      const bible = await esvBible();
      const q = `${BOOKS[book].name} ${chapter}`;
      const url = `https://api.esv.org/v3/passage/text/?q=${encodeURIComponent(q)}&include-headings=false&include-footnotes=false&include-footnote-body=false&include-short-copyright=false&include-passage-references=false&include-verse-numbers=true&include-first-verse-numbers=true&include-selahs=true&indent-paragraphs=0&indent-poetry=false&indent-declares=0&indent-psalm-doxology=0`;
      const raw = window.sp
        ? await window.sp.getText(url, key)
        : await fetch(url, { headers: { Authorization: `Token ${key}` } }).then((r) => {
            if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'The ESV key was not accepted.' : `ESV request failed (${r.status})`);
            return r.text();
          });
      const j = JSON.parse(raw) as { passages: string[] };
      const verses = parseEsvText(j.passages.join(' '));
      const ch = bible.books[book][chapter - 1];
      for (const [n, t] of verses) if (n >= 1) ch[n - 1] = t;
      // ESV may have a verse more or less than the KJV in a few places.
      ch.length = Math.max(...verses.keys(), 0) || ch.length;
    })();
    p.catch(() => loaded.delete(id));
    loaded.set(id, p);
  }
  return loaded.get(id)!;
}
