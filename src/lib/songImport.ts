// Song file import: plain text / CCLI SongSelect, OpenLyrics XML (OpenLP, many apps) and OpenSong.
import type { Song } from '../types';
import { importSongText } from './songs';
import { uid } from './util';

const KIND: Record<string, string> = { v: 'Verse', c: 'Chorus', b: 'Bridge', p: 'Pre-Chorus', e: 'Ending', t: 'Tag', i: 'Intro', o: 'Outro' };

function label(code: string) {
  const m = code.trim().toLowerCase().match(/^([a-z]+)(\d*)/);
  if (!m) return code;
  const k = KIND[m[1][0]] ?? m[1];
  return m[2] ? `${k} ${m[2]}` : k;
}

function blank(title: string): Song {
  return { id: uid('song_'), title, author: '', copyright: '', ccli: '', key: '', text: '', arrangement: '', linesPerSlide: 4, updatedAt: Date.now() };
}

function parseOpenLyrics(doc: Document, fileName: string): Song {
  const q = (sel: string) => doc.getElementsByTagName(sel);
  const song = blank(q('title')[0]?.textContent?.trim() || fileName);
  song.author = [...q('author')].map((a) => a.textContent?.trim()).filter(Boolean).join(', ');
  song.copyright = q('copyright')[0]?.textContent?.trim() ?? '';
  song.ccli = q('ccliNo')[0]?.textContent?.trim() ?? '';
  song.key = q('key')[0]?.textContent?.trim() ?? '';
  const parts: string[] = [];
  for (const v of [...q('verse')]) {
    const lines = [...v.getElementsByTagName('lines')]
      .map((l) => {
        // <br/> elements mark line breaks; chords/comments are dropped.
        let t = '';
        l.childNodes.forEach((n) => {
          if (n.nodeType === 3) t += n.textContent;
          else if ((n as Element).tagName === 'br') t += '\n';
          else if ((n as Element).tagName !== 'comment' && (n as Element).tagName !== 'chord') t += n.textContent;
        });
        return t
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n');
    if (lines) parts.push(`[${label(v.getAttribute('name') ?? 'v')}]\n${lines}`);
  }
  song.text = parts.join('\n\n');
  const order = q('verseOrder')[0]?.textContent?.trim();
  if (order) song.arrangement = order.split(/\s+/).map((c) => label(c)).join(', ');
  return song;
}

function parseOpenSong(doc: Document, fileName: string): Song {
  const get = (t: string) => doc.getElementsByTagName(t)[0]?.textContent?.trim() ?? '';
  const song = blank(get('title') || fileName);
  song.author = get('author');
  song.copyright = get('copyright');
  song.ccli = get('ccli');
  song.key = get('key');
  const out: string[] = [];
  for (const raw of get('lyrics').split('\n')) {
    const m = raw.match(/^\[(\w+)\]/);
    if (m) out.push('', `[${label(m[1])}]`);
    else if (raw.startsWith('.') || raw.startsWith(';')) continue; // chord / comment lines
    else if (raw.trim() === '') out.push('');
    else out.push(raw.replace(/^\s?\d?/, '').replace(/\|/g, '').trim());
  }
  song.text = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const order = get('presentation');
  if (order) song.arrangement = order.split(/\s+/).map(label).join(', ');
  return song;
}

export function parseSongFile(fileName: string, text: string): Song | null {
  const t = text.trim();
  if (t.startsWith('<')) {
    const doc = new DOMParser().parseFromString(t, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) return null;
    const base = fileName.replace(/\.[^.]+$/, '');
    if (doc.documentElement.tagName === 'song' && doc.getElementsByTagName('lyrics')[0]?.getElementsByTagName('verse').length) return parseOpenLyrics(doc, base);
    if (doc.documentElement.tagName === 'song') return parseOpenSong(doc, base);
    return null;
  }
  return importSongText(fileName, text);
}

// ---------- pasted lyrics and whole collections ----------

const SECTION_WORD = /^(verse|chorus|refrain|bridge|pre-?chorus|tag|ending|intro|outro|stanza|ẹsẹ|egbe|ègbè|nnyesoo|chorus)\b\s*(\d*)\s*[:.)-]?\s*$/i;

/**
 * Turns pasted lyrics into the app's song format: paragraphs become verses, a paragraph that comes back
 * word for word becomes the chorus, and lines like "Chorus:" or "Verse 2" become headings.
 */
export function formatPastedLyrics(raw: string): string {
  const text = raw.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim();
  if (/^\[[^\]]+\]/m.test(text)) return text; // already has [Verse 1] style headings
  const paras: { head?: string; body: string }[] = [];
  for (const block of text.split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    let head: string | undefined;
    const m = lines[0].match(SECTION_WORD);
    if (m) {
      lines.shift();
      const w = m[1].toLowerCase();
      head = /chorus|refrain|egbe|ègbè|nnyesoo/.test(w) ? 'Chorus' : /bridge/.test(w) ? 'Bridge' : /pre/.test(w) ? 'Pre-Chorus' : /tag|ending|outro/.test(w) ? 'Ending' : /intro/.test(w) ? 'Intro' : 'Verse';
      if (m[2]) head += ` ${m[2]}`;
    }
    // Strip a leading hymn verse number like "1." or "2)".
    if (lines[0]) lines[0] = lines[0].replace(/^\d{1,2}[.)]\s+/, '');
    if (lines.length) paras.push({ head, body: lines.join('\n') });
  }
  const counts = new Map<string, number>();
  for (const p of paras) counts.set(p.body, (counts.get(p.body) ?? 0) + 1);
  const seen = new Set<string>();
  let v = 0;
  const out: string[] = [];
  for (const p of paras) {
    const repeated = (counts.get(p.body) ?? 0) > 1;
    if (repeated && seen.has(p.body)) continue; // the arrangement repeats it
    seen.add(p.body);
    let head = p.head;
    if (!head) head = repeated ? 'Chorus' : `Verse ${++v}`;
    else if (head === 'Verse') head = `Verse ${++v}`;
    else if (head.startsWith('Verse ')) v = Number(head.slice(6)) || v;
    out.push(`[${head}]\n${p.body}`);
  }
  return out.join('\n\n');
}

/** Builds an arrangement that repeats the chorus after each verse when the pasted text did so. */
export function songFromPaste(title: string, raw: string, extra: Partial<Song> = {}): Song {
  const song = blank(title.trim() || 'Untitled song');
  song.text = formatPastedLyrics(raw);
  const heads = [...song.text.matchAll(/^\[([^\]]+)\]/gm)].map((m) => m[1]);
  if (heads.includes('Chorus') && heads.filter((h) => h.startsWith('Verse')).length > 1) {
    song.arrangement = heads
      .filter((h) => h !== 'Chorus')
      .flatMap((h) => (h.startsWith('Verse') ? [h, 'Chorus'] : [h]))
      .join(', ');
  }
  return { ...song, ...extra };
}

/** Reads a whole hymnal or song collection: JSON (array of songs, or {songs:[…]}) or CSV with title and lyrics columns. */
export function parseSongCollection(fileName: string, text: string): Song[] {
  const collection = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  const t = text.trim();
  if (t.startsWith('[') || t.startsWith('{')) {
    let data: unknown;
    try {
      data = JSON.parse(t);
    } catch {
      return [];
    }
    const list = Array.isArray(data) ? data : ((data as Record<string, unknown>).songs ?? (data as Record<string, unknown>).hymns ?? Object.values(data as object));
    if (!Array.isArray(list)) return [];
    return list.flatMap((o) => {
      if (!o || typeof o !== 'object') return [];
      const r = o as Record<string, unknown>;
      const str = (...keys: string[]) => keys.map((k) => r[k]).find((v) => typeof v === 'string' || typeof v === 'number');
      const title = String(str('title', 'name', 'Title', 'heading') ?? '');
      let lyrics = str('lyrics', 'text', 'content', 'body', 'Lyrics') as string | undefined;
      const parts = r.verses ?? r.stanzas ?? r.sections;
      if (!lyrics && Array.isArray(parts)) {
        lyrics = parts
          .map((p) => {
            if (typeof p === 'string') return p;
            const q = p as Record<string, unknown>;
            const body = String(q.text ?? q.lyrics ?? q.content ?? (Array.isArray(q.lines) ? q.lines.join('\n') : ''));
            const kind = String(q.type ?? q.label ?? q.name ?? '');
            return /chorus|refrain/i.test(kind) ? `Chorus\n${body}` : body;
          })
          .join('\n\n');
        const chorus = r.chorus ?? r.refrain;
        if (typeof chorus === 'string' && chorus.trim()) lyrics += `\n\nChorus\n${chorus}`;
      }
      if (!lyrics || !String(lyrics).trim()) return [];
      const num = str('number', 'no', 'id', 'hymnNumber');
      return [songFromPaste(title || `Hymn ${num ?? ''}`.trim(), String(lyrics), { author: String(str('author', 'writer', 'composer') ?? ''), collection, number: num !== undefined ? String(num) : undefined })];
    });
  }
  // CSV: header row with a title column and a lyrics/text column.
  const rows = parseCsv(t);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.toLowerCase().trim());
  const ti = head.findIndex((h) => /title|name/.test(h));
  const li = head.findIndex((h) => /lyric|text|content|words/.test(h));
  if (ti < 0 || li < 0) return [];
  const ai = head.findIndex((h) => /author|writer/.test(h));
  const ni = head.findIndex((h) => /^(no|number|#)$/.test(h));
  return rows
    .slice(1)
    .filter((r) => r[li]?.trim())
    .map((r) => songFromPaste(r[ti], r[li], { author: ai >= 0 ? r[ai] : '', collection, number: ni >= 0 ? r[ni] : undefined }));
}

function parseCsv(t: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') row.push(cell), (cell = '');
    else if (c === '\n') row.push(cell), rows.push(row), (row = []), (cell = '');
    else if (c !== '\r') cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}
