// Builds public/data/redletter.json: where the words of Jesus are in each New Testament verse.
// Source: public-domain KJV USFM with \wj (words of Jesus) markers, e.g. the KJV files in github.com/msavli/SloKJV
// (PTXprint/osis2usfm/SloKJV/release/KJV). Usage: node scripts/prepare-redletter.mjs folder-with-41MAT...67REV.usfm
// Output: { kjv: { "b.c.v": [[start, end], ...] }  (character ranges in our bundled KJV text),
//           whole: ["b.c.v", ...] }                 (verses that are entirely His words; used for other translations)
import fs from 'node:fs';
import path from 'node:path';

const USFM = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
const dir = process.argv[2];
const kjv = JSON.parse(fs.readFileSync('public/bibles/KJV.json', 'utf8'));
const out = { kjv: {}, whole: [], _source: 'Words of Jesus marked from the public-domain KJV (\\wj markup).' };
let exact = 0, located = 0, missed = 0;

for (const f of fs.readdirSync(dir).filter((x) => /\.usfm$/i.test(x)).sort()) {
  const raw = fs.readFileSync(path.join(dir, f), 'utf8');
  const code = raw.match(/\\id (\S+)/)[1];
  const b = USFM.indexOf(code);
  // Drop footnotes/cross references, then walk chapter and verse markers.
  const text = raw.replace(/\\(f|x|fe) .*?\\\1\*/gs, '').replace(/\\w ([^|\\]*)\|[^\\]*\\w\*/g, '$1');
  let c = 0;
  for (const piece of text.split(/(?=\\c \d+|\\v \d+)/)) {
    const cm = piece.match(/^\\c (\d+)/);
    if (cm) { c = +cm[1]; continue; }
    const vm = piece.match(/^\\v (\d+)\s?([\s\S]*)/);
    if (!vm) continue;
    const v = +vm[1];
    // Build clean text while recording \wj spans.
    let clean = '', inWj = false, start = 0;
    const spans = [];
    const tokens = vm[2].split(/(\\\+?[a-z0-9]+\*?)/);
    for (const t of tokens) {
      if (!t) continue;
      if (t.startsWith('\\')) {
        if (t === '\\wj') { inWj = true; start = clean.length; }
        else if (t === '\\wj*') { inWj = false; spans.push([start, clean.length]); }
        else if (/^\\(p|m|q\d?|pi\d?|b|nb|li\d?|s\d?|d|ms\d?|mr|r|cl|sp)$/.test(t)) clean += ' ';
        continue;
      }
      clean += t.replace(/\s+/g, ' ');
    }
    if (inWj) spans.push([start, clean.length]);
    if (!spans.length) continue;
    // Trim spaces inside spans and the whole text.
    const lead = clean.length - clean.trimStart().length;
    clean = clean.trim().replace(/ +/g, ' ');
    const segs = spans.map(([s, e]) => vm[2] && [s - lead, e - lead]).map(([s, e]) => [Math.max(0, s), Math.min(clean.length, e)]);
    const words = segs.map(([s, e]) => clean.slice(s, e).trim()).filter(Boolean);
    const ours = kjv.books[b]?.[c - 1]?.[v - 1];
    const key = `${b}.${c}.${v}`;
    if (!ours) { missed++; continue; }
    const ranges = [];
    let from = 0;
    for (const w of words) {
      const i = ours.indexOf(w, from);
      if (i >= 0) { ranges.push([i, i + w.length]); from = i + w.length; continue; }
      // Fall back: match the first and last few words.
      const ws = w.split(' ');
      const head = ws.slice(0, 3).join(' '), tail = ws.slice(-3).join(' ');
      const hi = ours.indexOf(head, from), ti = ours.indexOf(tail, Math.max(from, hi));
      if (hi >= 0 && ti >= hi) { ranges.push([hi, ti + tail.length]); from = ti + tail.length; }
    }
    if (!ranges.length) { missed++; continue; }
    if (ours === clean) exact++; else located++;
    out.kjv[key] = ranges;
    const covered = ranges.reduce((n, [s, e]) => n + e - s, 0);
    if (covered / ours.length >= 0.85) out.whole.push(key);
  }
}
fs.mkdirSync('public/data', { recursive: true });
fs.writeFileSync('public/data/redletter.json', JSON.stringify(out));
console.log({ verses: Object.keys(out.kjv).length, whole: out.whole.length, exact, located, missed });
