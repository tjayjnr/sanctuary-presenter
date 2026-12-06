// Converts scrollmapper/bible_databases JSON files into compact per-version files.
// Usage: node scripts/prepare-bibles.mjs <sourceDir>
import fs from 'node:fs';
import path from 'node:path';

const src = process.argv[2];
const out = path.resolve('public/bibles');
const versions = [
  { id: 'KJV', file: 'KJV.json', name: 'King James Version' },
  { id: 'NHEB', file: 'NHEB.json', name: 'New Heart English Bible' },
  { id: 'ASV', file: 'ASV.json', name: 'American Standard Version' },
  { id: 'WBT', file: 'Webster.json', name: 'Webster Bible' },
  { id: 'YLT', file: 'YLT.json', name: "Young's Literal Translation" },
  { id: 'BBE', file: 'BBE.json', name: 'Bible in Basic English' },
];
fs.mkdirSync(out, { recursive: true });
const manifest = [];
for (const v of versions) {
  const d = JSON.parse(fs.readFileSync(path.join(src, v.file), 'utf8'));
  if (d.books.length !== 66) throw new Error(`${v.id}: expected 66 books`);
  const books = d.books.map((b) =>
    b.chapters.map((c) => c.verses.map((x) => String(x.text).replace(/`/g, '‘').replace(/\*/g, '').replace(/\s+/g, ' ').trim())),
  );
  fs.writeFileSync(path.join(out, `${v.id}.json`), JSON.stringify({ id: v.id, name: v.name, books }));
  manifest.push({ id: v.id, name: v.name });
  console.log(v.id, 'ok');
}
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest));
