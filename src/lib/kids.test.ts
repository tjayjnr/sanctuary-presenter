import { describe, expect, it } from 'vitest';
import { BLANK, memoryVerseSlides } from './kids';

describe('memory verse', () => {
  it('hides more words each round, keeping first letters and punctuation', () => {
    const s = memoryVerseSlides('Be kind, and love one another always.', 'Test 1:1', 4);
    expect(s).toHaveLength(5);
    expect(s[0]).toBe('Be kind, and love one another always.\n— Test 1:1');
    const blanks = s.map((x) => (x.split(' ').filter((w) => w.includes(BLANK)).length));
    for (let i = 1; i < blanks.length; i++) expect(blanks[i]).toBeGreaterThanOrEqual(blanks[i - 1]);
    expect(s[4].split('\n')[0].replaceAll(BLANK, '_')).toBe('B__ k___, a__ l___ o__ a___ a___.');
  });
});
