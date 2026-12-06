import { describe, it, expect } from 'vitest';
import { parseSections, arrange, importSongText } from './songs';

describe('song parsing', () => {
  it('splits sections and slides', () => {
    const s = parseSections('[Verse 1]\na\nb\n\nc\nd\n\nChorus:\ne\nf\ng\nh\ni\nj');
    expect(s.map((x) => x.label)).toEqual(['Verse 1', 'Chorus']);
    expect(s[0].slides).toEqual(['a\nb', 'c\nd']);
    expect(s[1].slides).toEqual(['e\nf\ng', 'h\ni\nj']);
  });
  it('arranges', () => {
    const s = parseSections('Verse 1\na\nChorus\nb\nVerse 2\nc');
    expect(arrange(s, 'V1 C V2 C').map((x) => x.label)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
  });
  it('imports SongSelect text', () => {
    const song = importSongText('x.txt', 'My Song\n\nVerse 1\nline one\n\nChorus\nline two\n\nCCLI Song # 12345\nJane Writer\n© 2020 Some Music\nFor use solely with the SongSelect Terms\nCCLI License # 999');
    expect(song.title).toBe('My Song');
    expect(song.ccli).toBe('12345');
    expect(song.author).toBe('Jane Writer');
    expect(song.copyright).toBe('2020 Some Music');
    expect(parseSections(song.text).map((x) => x.label)).toEqual(['Verse 1', 'Chorus']);
  });
});
