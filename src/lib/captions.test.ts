import { describe, expect, it } from 'vitest';
import { captionTail } from './captions';

describe('captionTail', () => {
  it('keeps the newest phrases that fit', () => {
    expect(captionTail(['one two', 'three four', 'five'], 16)).toBe('three four five');
  });
  it('trims a single long phrase from the front at a word boundary', () => {
    const t = captionTail(['alpha beta gamma delta epsilon'], 14);
    expect(t.startsWith('…')).toBe(true);
    expect(t.length).toBeLessThanOrEqual(15);
    expect(t.endsWith('epsilon')).toBe(true);
  });
  it('is empty with nothing said', () => {
    expect(captionTail([])).toBe('');
  });
});
