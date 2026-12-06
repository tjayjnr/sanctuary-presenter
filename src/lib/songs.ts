// Lyrics text format:
//   [Verse 1]  or  Verse 1   or  Chorus:   start a section
//   a blank line inside a section starts a new slide
//   long sections are split automatically by "lines per slide"
// This matches the plain-text exports from CCLI SongSelect, so those files import directly.
import type { Song, Slide } from '../types';
import { uid } from './util';

export interface Section {
  label: string;
  slides: string[];
}

const SECTION_RE =
  /^\s*\[?\s*((?:verse|chorus|pre-?chorus|bridge|tag|intro|outro|ending|refrain|interlude|vamp|coda|hook|instrumental|turnaround|misc|post-?chorus)(?:\s*\d+[a-z]?)?)\s*\]?\s*:?\s*$/i;
const SHORT_RE = /^\s*\[\s*([a-z]{1,3}\d*)\s*\]\s*$/i; // [V1] [C] [B]

const SHORT_NAMES: Record<string, string> = { v: 'Verse', c: 'Chorus', b: 'Bridge', pc: 'Pre-Chorus', t: 'Tag', i: 'Intro', o: 'Outro', e: 'Ending' };

function niceLabel(raw: string) {
  const short = raw.match(/^([a-z]{1,2})(\d*)$/i);
  if (short && SHORT_NAMES[short[1].toLowerCase()]) return `${SHORT_NAMES[short[1].toLowerCase()]}${short[2] ? ' ' + short[2] : ''}`;
  return raw
    .replace(/\s+/g, ' ')
    .replace(/(\D)(\d)/, '$1 $2')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function parseSections(text: string, linesPerSlide = 4): Section[] {
  const sections: Section[] = [];
  let cur: { label: string; blocks: string[][] } | null = null;
  let block: string[] = [];
  const flushBlock = () => {
    if (block.length) {
      if (!cur) cur = { label: sections.length ? 'Section' : 'Verse 1', blocks: [] };
      cur.blocks.push(block);
    }
    block = [];
  };
  const flushSection = () => {
    flushBlock();
    if (cur && cur.blocks.length) {
      const slides: string[] = [];
      for (const b of cur.blocks) {
        const n = Math.max(1, linesPerSlide);
        if (b.length <= n) slides.push(b.join('\n'));
        else {
          // split evenly: 6 lines with max 4 -> 3 + 3, not 4 + 2
          const parts = Math.ceil(b.length / n);
          const size = Math.ceil(b.length / parts);
          for (let i = 0; i < b.length; i += size) slides.push(b.slice(i, i + size).join('\n'));
        }
      }
      sections.push({ label: cur.label, slides });
    }
    cur = null;
  };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    const m = line.match(SECTION_RE) || line.match(SHORT_RE);
    if (m) {
      flushSection();
      cur = { label: niceLabel(m[1]), blocks: [] };
    } else if (!line.trim()) {
      flushBlock();
    } else {
      block.push(line.trim());
    }
  }
  flushSection();
  // Number duplicate generic labels: Verse, Verse -> Verse 1, Verse 2
  const counts: Record<string, number> = {};
  sections.forEach((s) => (counts[s.label] = (counts[s.label] || 0) + 1));
  const seen: Record<string, number> = {};
  sections.forEach((s) => {
    if (counts[s.label] > 1 && !/\d/.test(s.label)) {
      seen[s.label] = (seen[s.label] || 0) + 1;
      s.label = `${s.label} ${seen[s.label]}`;
    }
  });
  return sections;
}

const ABBR: Record<string, string> = { v: 'verse', c: 'chorus', b: 'bridge', pc: 'pre-chorus', t: 'tag', i: 'intro', o: 'outro', e: 'ending' };

/** Arrangement like "V1 C V2 C B C" or "Verse 1, Chorus, Verse 2". Empty = sections in order. */
export function arrange(sections: Section[], arrangement: string): Section[] {
  const a = arrangement.trim();
  if (!a) return sections;
  const tokens = a.includes(',') ? a.split(',') : a.split(/\s+(?=[a-z])/i);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const out: Section[] = [];
  for (const t of tokens) {
    const m = t.trim().match(/^([a-z-]+)\s*(\d*)$/i);
    if (!m) continue;
    const name = ABBR[m[1].toLowerCase()] ?? m[1];
    const key = norm(name + m[2]);
    const sec = sections.find((s) => norm(s.label) === key) ?? (m[2] ? undefined : sections.find((s) => norm(s.label).startsWith(norm(name))));
    if (sec) out.push(sec);
  }
  return out.length ? out : sections;
}

export function songSlides(song: Song, showFooter: boolean): Slide[] {
  const sections = arrange(parseSections(song.text, song.linesPerSlide || 4), song.arrangement);
  const footer = showFooter
    ? [song.title, song.author, song.copyright ? `© ${song.copyright.replace(/^©\s*/, '')}` : '', song.ccli ? `CCLI #${song.ccli}` : '']
        .filter(Boolean)
        .join(' · ')
    : undefined;
  const slides: Slide[] = [];
  sections.forEach((s, si) =>
    s.slides.forEach((text, i) =>
      slides.push({ id: `${song.id}-${si}-${i}`, kind: 'text', text, label: s.slides.length > 1 ? `${s.label} (${i + 1}/${s.slides.length})` : s.label, footer }),
    ),
  );
  return slides;
}

/** Imports a plain-text lyric file (e.g. a CCLI SongSelect .txt export). */
export function importSongText(fileName: string, text: string): Song {
  const lines = text.replace(/\r/g, '').split('\n');
  let title = '';
  let ccli = '';
  let copyright = '';
  let author = '';
  const body: string[] = [];
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  // SongSelect files start with the title, then a blank line, then sections.
  if (i < lines.length && !SECTION_RE.test(lines[i])) {
    title = lines[i].trim();
    i++;
  }
  let footer = false;
  for (; i < lines.length; i++) {
    const l = lines[i];
    const ccliM = l.match(/CCLI Song\s*#?\s*(\d+)/i);
    if (ccliM) {
      ccli = ccliM[1];
      footer = true;
      continue;
    }
    if (footer) {
      const t = l.trim();
      if (!t || /CCLI Licen[cs]e/i.test(t) || /For use solely/i.test(t)) continue;
      if (/^©|copyright|\(c\)/i.test(t)) copyright = t.replace(/^©\s*/, '');
      else if (!author) author = t;
      continue;
    }
    body.push(l);
  }
  return {
    id: uid('song_'),
    title: title || fileName.replace(/\.[^.]+$/, ''),
    author,
    copyright,
    ccli,
    key: '',
    text: body.join('\n').trim(),
    arrangement: '',
    linesPerSlide: 4,
    updatedAt: Date.now(),
  };
}
