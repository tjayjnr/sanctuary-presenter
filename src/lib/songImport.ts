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
