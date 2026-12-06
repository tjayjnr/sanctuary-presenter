import { describe, expect, it } from 'vitest';
import { formatPastedLyrics, parseSongCollection, songFromPaste } from './songImport';

const A = 'line one of the first part\nline two of the first part';
const C = 'shared repeated line\nanother repeated line';
const B = 'line one of the second part\nline two of the second part';

describe('pasted lyrics', () => {
  it('finds the chorus from repetition', () => {
    const t = formatPastedLyrics(`${A}\n\n${C}\n\n${B}\n\n${C}`);
    expect(t).toBe(`[Verse 1]\n${A}\n\n[Chorus]\n${C}\n\n[Verse 2]\n${B}`);
    expect(songFromPaste('x', `${A}\n\n${C}\n\n${B}\n\n${C}`).arrangement).toBe('Verse 1, Chorus, Verse 2, Chorus');
  });
  it('reads headings and hymn numbers', () => {
    const t = formatPastedLyrics(`1. ${A}\n\nChorus:\n${C}\n\nVerse 2\n${B}`);
    expect(t).toBe(`[Verse 1]\n${A}\n\n[Chorus]\n${C}\n\n[Verse 2]\n${B}`);
  });
});

describe('collections', () => {
  it('reads JSON arrays', () => {
    const songs = parseSongCollection('twi_hymns.json', JSON.stringify([{ number: 5, title: 'Song five', verses: [A, B], chorus: C }]));
    expect(songs).toHaveLength(1);
    expect(songs[0].collection).toBe('twi hymns');
    expect(songs[0].number).toBe('5');
    expect(songs[0].text).toContain('[Chorus]');
  });
  it('reads CSV', () => {
    const csv = `title,lyrics\n"Song a","${A}\n\n${B}"`;
    const songs = parseSongCollection('my.csv', csv);
    expect(songs[0].title).toBe('Song a');
    expect(songs[0].text).toContain('[Verse 2]');
  });
});
