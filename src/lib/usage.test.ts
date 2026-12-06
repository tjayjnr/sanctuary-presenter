import { describe, expect, it } from 'vitest';
import type { Library, Song } from '../types';
import { logSongUse, usageCsv, usageReport } from './usage';

const song = (id: string, title: string, copyright = '© 2020 Someone', ccli = '1234567'): Song => ({ id, title, author: 'A, B', copyright, ccli, key: '', text: '', arrangement: '', linesPerSlide: 4, updatedAt: 0 });

describe('song usage', () => {
  it('logs a song once per day and reports by song', () => {
    const lib = { usage: [] } as unknown as Library;
    const a = song('a', 'Song "A"');
    const h = song('h', 'Old hymn', 'Public Domain', '');
    expect(logSongUse(lib, a, '2026-12-06', 'Sunday')).toBe(true);
    expect(logSongUse(lib, a, '2026-12-06', 'Sunday')).toBe(false);
    logSongUse(lib, a, '2026-12-13', 'Sunday');
    logSongUse(lib, h, '2026-12-13', 'Sunday');
    const rows = usageReport(lib.usage!, '2026-12-01', '2026-12-31', false);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ title: 'Song "A"', count: 2, ccli: '1234567' });
    expect(usageReport(lib.usage!, '2026-12-01', '2026-12-31', true)).toHaveLength(2);
    expect(usageReport(lib.usage!, '2026-12-10', '2026-12-31', false)[0].count).toBe(1);
    const csv = usageCsv(rows, true);
    expect(csv.split('\r\n')[1]).toBe('"Song ""A""","A, B",1234567,2,2,2026-12-06 2026-12-13');
  });
});
