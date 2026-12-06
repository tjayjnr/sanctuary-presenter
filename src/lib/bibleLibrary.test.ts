import { describe, it, expect } from 'vitest';
import { convertComplete } from './bibleLibrary';

describe('online Bible conversion', () => {
  it('maps book codes and verse numbers into our layout', () => {
    const b = convertComplete('ao-X', {
      translation: { shortName: 'X', name: 'Test' },
      books: [
        { id: 'JHN', chapters: [{ chapter: { number: 3, content: [{ type: 'heading' }, { type: 'verse', number: 16, text: 'For God so loved' }, { type: 'verse', number: 17, text: 'For God sent' }] } }] },
        { id: 'TOB', chapters: [] },
      ],
    });
    expect(b.short).toBe('X');
    expect(b.books[42][2][15]).toBe('For God so loved');
    expect(b.books[42][2][0]).toBe('');
    expect(b.books[42][0]).toEqual([]);
    expect(b.books[0]).toEqual([]);
  });
});
