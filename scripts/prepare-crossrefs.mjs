// Builds public/data/crossrefs.json from the OpenBible.info cross-reference list (CC-BY, www.openbible.info).
// Usage: node scripts/prepare-crossrefs.mjs path/to/cross_references.txt
// Keeps the 10 best-voted references for each verse. Keys and values use 0-based book index: "b.c.v" or "b.c.v-v2".
import fs from 'node:fs';

const OSIS = 'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split(' ');
const idx = Object.fromEntries(OSIS.map((b, i) => [b, i]));
const parse = (s) => {
  const [b, c, v] = s.split('.');
  return idx[b] === undefined ? null : [idx[b], +c, +v];
};

const src = process.argv[2];
if (!src) throw new Error('Pass the path to cross_references.txt');
const map = new Map();
for (const line of fs.readFileSync(src, 'utf8').split('\n').slice(1)) {
  const [from, to, votes] = line.trim().split('\t');
  if (!to) continue;
  const f = parse(from);
  const [a, z] = to.split('-');
  const t = parse(a);
  if (!f || !t) continue;
  const e = z ? parse(z) : null;
  const key = f.join('.');
  const val = t.join('.') + (e && e[0] === t[0] && e[1] === t[1] && e[2] > t[2] ? '-' + Math.min(e[2], t[2] + 5) : '');
  if (!map.has(key)) map.set(key, []);
  map.get(key).push([val, +votes]);
}
const out = {};
for (const [k, list] of map) {
  const best = list.filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 10).map((x) => x[0]);
  if (best.length) out[k] = best.join(' ');
}
out._source = 'Cross references from OpenBible.info (CC-BY), www.openbible.info/labs/cross-references';
fs.writeFileSync('public/data/crossrefs.json', JSON.stringify(out));
console.log('verses with cross references:', Object.keys(out).length - 1);
