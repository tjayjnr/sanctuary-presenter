import { describe, expect, it } from 'vitest';
import { cleanFlier, lyricsToText, scriptureRefs, sermonToItems, slidesToItem, themeFromResult, slidesSchema, themeSchema, flierSchema, lyricsSchema, sermonSchema, scriptureSchema } from './tasks';
import { parseJSONLoose as parseJSONLooseForTest } from './client';
import { parseSections } from '../lib/songs';

describe('AI converters', () => {
  it('turns slides into one slides item separated by ---', () => {
    const it = slidesToItem({ title: 'News', slides: [{ text: 'Welcome' }, { text: ' ' }, { text: 'Camp\nDec 20' }] });
    expect(it.type).toBe('slides');
    expect(it.body).toBe('Welcome\n---\nCamp\nDec 20');
  });

  it('formats lyrics in the song text format the app parses', () => {
    const text = lyricsToText({
      title: 'T',
      author: '',
      sections: [
        { label: 'Verse 1', slides: [{ lines: ['a', 'b'] }, { lines: ['c', 'd'] }] },
        { label: 'Chorus', slides: [{ lines: ['e', 'f', 'g'] }] },
      ],
    });
    const secs = parseSections(text, 4);
    expect(secs.map((s) => s.label)).toEqual(['Verse 1', 'Chorus']);
    expect(secs[0].slides).toEqual(['a\nb', 'c\nd']);
  });

  it('keeps only references the app can parse', () => {
    const refs = scriptureRefs({ references: [{ reference: 'John 3:16', reason: 'x' }, { reference: 'Not a verse', reason: 'y' }, { reference: 'Psalm 23', reason: 'z' }] });
    expect(refs).toHaveLength(2);
    expect(refs[0].ref).toMatchObject({ chapter: 3, verseStart: 16, verseEnd: 16 });
    expect(refs[1].ref.verseEnd).toBe(999);
  });

  it('builds sermon service items with stage notes', () => {
    const items = sermonToItems(
      {
        title: 'Abide',
        bigIdea: 'Stay close',
        mainScripture: 'John 15:1-8',
        points: [
          { heading: 'The vine', scripture: 'John 15:1', summary: 's' },
          { heading: 'Pruning', scripture: '', summary: 's' },
        ],
        application: 'a',
        prayer: 'p',
      },
      'KJV',
    );
    expect(items.map((i) => i.type)).toEqual(['header', 'scripture', 'slides', 'scripture']);
    const slides = items[2] as Extract<(typeof items)[number], { type: 'slides' }>;
    expect(slides.body.split('\n---\n')).toHaveLength(3);
    expect(slides.notes).toContain('1. The vine');
  });

  it('cleans flier colours and fonts', () => {
    const f = cleanFlier({
      headline: 'H', subheadline: '', date: '', time: '', location: '', details: ['a', '', 'b', 'c', 'd', 'e'], callToAction: '',
      style: 'weird' as never, font: 'Comic Sans', imagePrompt: '',
      colors: { background1: 'red', background2: '#123', accent: '#abcdef', text: '' },
    });
    expect(f.style).toBe('modern');
    expect(f.font).toBe('Montserrat');
    expect(f.details).toEqual(['a', 'b', 'c', 'd']);
    expect(f.colors.background1).toBe('#14112b');
    expect(f.colors.background2).toBe('#123');
  });

  it('makes a safe theme from AI output', () => {
    const t = themeFromResult({
      name: 'Advent', category: 'lyrics',
      background: { type: 'motion', colors: ['#200040', 'bad'], angle: 900, motion: 'aurora' },
      font: { family: 'Lora', weight: 650, size: 400, color: '#fff', uppercase: false, italic: true, lineHeight: 1.3 },
      align: 'center', valign: 'middle', shadow: true, box: { enabled: false, color: '#000', opacity: 0.4 }, referenceColor: '#f0c040',
    });
    expect(t.bg.colors).toHaveLength(3);
    expect(t.bg.angle).toBe(360);
    expect(t.font.size).toBe(160);
    expect(t.font.weight).toBe(700);
    expect(t.builtIn).toBe(false);
  });

  it('parses JSON wrapped in code fences or prose', () => {
    expect(parseJSONLooseForTest<{ a: number }>('```json\n{"a":1}\n```').a).toBe(1);
    expect(parseJSONLooseForTest<{ a: number }>('Here you go: {"a":2} Hope it helps').a).toBe(2);
    expect(() => parseJSONLooseForTest('nope')).toThrow();
  });

  it('uses strict-compatible schemas (every property required, no extras)', () => {
    const check = (s: Record<string, unknown>) => {
      if (s.type === 'object') {
        const props = s.properties as Record<string, Record<string, unknown>>;
        expect(s.additionalProperties).toBe(false);
        expect([...(s.required as string[])].sort()).toEqual(Object.keys(props).sort());
        Object.values(props).forEach(check);
      }
      if (s.type === 'array') check(s.items as Record<string, unknown>);
    };
    [slidesSchema, themeSchema, flierSchema, lyricsSchema, sermonSchema, scriptureSchema].forEach(check);
  });
});
