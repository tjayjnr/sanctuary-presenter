import { describe, it, expect } from 'vitest';
import { findReferences, parseReference } from './refparser';
import { formatRef } from './bible';

const one = (s: string) => {
  const r = parseReference(s);
  return r ? formatRef({ ...r.ref, verseEnd: Math.min(r.ref.verseEnd, 999) }) : null;
};
const detect = (s: string) => findReferences(s).map((f) => formatRef(f.ref));

describe('typed references', () => {
  it.each([
    ['John 3:16', 'John 3:16'],
    ['jn 3:16-18', 'John 3:16-18'],
    ['1 cor 13 4', '1 Corinthians 13:4'],
    ['1cor13:4-7', '1 Corinthians 13:4-7'],
    ['ps 23', 'Psalms 23:1-999'],
    ['Rev 21.4', 'Revelation 21:4'],
    ['song of songs 2:4', 'Song of Solomon 2:4'],
    ['II Kings 2:11', '2 Kings 2:11'],
    ['gen', 'Genesis 1:1-999'],
    ['Isa 40 v 31', 'Isaiah 40:31'],
  ])('%s', (input, out) => expect(one(input)).toBe(out));
});

describe('spoken references in a sermon', () => {
  it('handles number words', () => {
    expect(detect('turn with me to John chapter three verse sixteen')).toEqual(['John 3:16']);
    expect(detect('first Corinthians thirteen verse four to seven says')).toEqual(['1 Corinthians 13:4-7']);
    expect(detect('in Psalm one hundred and nineteen verse one hundred and five')).toEqual(['Psalms 119:105']);
    expect(detect('Romans eight twenty eight')).toEqual(['Romans 8:28']);
    expect(detect('second Timothy 3 16 and 17')).toEqual(['2 Timothy 3:16-17']);
  });
  it('follows up a bare verse using the last chapter', () => {
    expect(detect('Read Ephesians 2:8. Now look at verse 10.')).toEqual(['Ephesians 2:8', 'Ephesians 2:10']);
  });
  it('ignores everyday words and abbreviations', () => {
    expect(detect('I am so glad it is a good job you came, mark my words')).toEqual([]);
    expect(detect('he is 3 years old')).toEqual([]);
  });
  it('finds several references', () => {
    expect(detect('Matthew 5:3, then Luke 6:20 and Revelation 22:21')).toEqual(['Matthew 5:3', 'Luke 6:20', 'Revelation 22:21']);
  });
});

describe('match text', () => {
  it('returns the words that were heard', () => {
    expect(findReferences('see Romans chapter eight verse twenty eight today')[0].match).toBe('Romans chapter eight verse twenty eight');
  });
});
