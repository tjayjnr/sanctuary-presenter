// Song usage log for copyright reporting (CCLI and similar). One entry per song per day.
import type { Library, Song, SongUse } from '../types';

export const isPublicDomain = (s: Pick<Song, 'copyright'>) => /public\s*domain/i.test(s.copyright || '');

/** Add a use of a song unless it was already logged today. Returns true when something was added. */
export function logSongUse(lib: Library, song: Song, date: string, service: string): boolean {
  const list = (lib.usage ??= []);
  if (list.some((u) => u.songId === song.id && u.date === date)) return false;
  list.push({ songId: song.id, title: song.title, author: song.author, ccli: song.ccli, date, service, publicDomain: isPublicDomain(song) });
  if (list.length > 20000) list.splice(0, list.length - 20000);
  return true;
}

export interface UsageRow {
  songId: string;
  title: string;
  author: string;
  ccli: string;
  count: number;
  dates: string[];
  publicDomain: boolean;
}

/** Group uses in [from, to] by song, most used first. */
export function usageReport(uses: SongUse[], from: string, to: string, includePD: boolean): UsageRow[] {
  const by = new Map<string, UsageRow>();
  for (const u of uses) {
    if (u.date < from || u.date > to) continue;
    if (u.publicDomain && !includePD) continue;
    const r = by.get(u.songId) ?? { songId: u.songId, title: u.title, author: u.author, ccli: u.ccli, count: 0, dates: [], publicDomain: u.publicDomain };
    r.count++;
    r.dates.push(u.date);
    // Keep the newest details (the song may have been edited, e.g. a CCLI number added).
    Object.assign(r, { title: u.title, author: u.author, ccli: u.ccli || r.ccli });
    by.set(u.songId, r);
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function usageCsv(rows: UsageRow[], streams: boolean) {
  const head = ['Song title', 'Author', 'CCLI song number', 'Times projected', ...(streams ? ['Times streamed'] : []), 'Dates'];
  const lines = rows.map((r) => [r.title, r.author, r.ccli, r.count, ...(streams ? [r.count] : []), r.dates.join(' ')].map(csvCell).join(','));
  return [head.join(','), ...lines].join('\r\n');
}
