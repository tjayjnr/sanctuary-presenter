import { useEffect, useState } from 'react';
import type { Library, ServiceItem, Slide, TextStyle, Theme, TriviaQuestion } from '../types';
import { TRIVIA_BANK } from '../lib/triviaBank';
import { BOOKS, formatRef, getVerses, loadBible, validateRef, type BibleData } from '../lib/bible';
import { songSlides } from '../lib/songs';
import { resolveTheme } from '../lib/themes';
import { loadRedLetter, redRanges } from '../lib/scriptureData';
import { ESV_ID, ensureEsvChapter } from '../lib/esv';

export function itemTitle(item: ServiceItem, lib: Library): string {
  switch (item.type) {
    case 'song':
      return lib.songs.find((s) => s.id === item.songId)?.title ?? 'Missing song';
    case 'scripture':
      return item.ref.verseEnd >= 999
        ? `${BOOKS[item.ref.book].name} ${item.ref.chapter} (${versionLabel(item.version, lib)})`
        : `${formatRef(item.ref)} (${versionLabel(item.version, lib)})`;
    case 'media':
      return lib.media.find((m) => m.id === item.mediaId)?.name ?? 'Missing media';
    case 'countdown':
      return `Countdown ${Math.round(item.seconds / 60)} min`;
    case 'slides':
      return item.title || 'Slides';
    case 'giving':
      return lib.settings.giving?.title || 'Giving';
    case 'trivia':
      return item.title || 'Bible trivia';
    case 'camera':
      return item.label || 'Camera';
    case 'deck':
      return item.title || 'Presentation';
    case 'header':
      return item.title;
  }
}

export function versionLabel(id: string, lib: Library) {
  return lib.settings.installedBibles?.find((b) => b.id === id)?.short ?? id;
}

export function itemTheme(item: ServiceItem, lib: Library): Theme {
  const base = baseItemTheme(item, lib);
  return 'style' in item && item.style ? applyTextStyle(base, item.style) : base;
}

/** Puts an item's own text changes (font, size, bold…) on top of its theme. */
export function applyTextStyle(theme: Theme, st: TextStyle): Theme {
  const f = theme.font;
  return {
    ...theme,
    align: st.align ?? theme.align,
    font: {
      ...f,
      family: st.family || f.family,
      size: Math.round(f.size * (st.scale ?? 1)),
      weight: st.bold === undefined ? f.weight : st.bold ? Math.max(700, f.weight) : Math.min(400, f.weight),
      italic: st.italic ?? f.italic,
      underline: st.underline ?? f.underline,
      uppercase: st.uppercase ?? f.uppercase,
      color: st.color || f.color,
    },
    ref: { ...theme.ref, size: Math.round(theme.ref.size * Math.min(1.4, Math.max(0.7, st.scale ?? 1))) },
  };
}

function baseItemTheme(item: ServiceItem, lib: Library): Theme {
  const s = lib.settings;
  const own = 'themeId' in item ? item.themeId : undefined;
  if (item.type === 'scripture') return resolveTheme(own, lib.themes, s.scriptureThemeId);
  if (item.type === 'song') {
    const song = lib.songs.find((x) => x.id === item.songId);
    return resolveTheme(own ?? song?.themeId, lib.themes, s.songThemeId);
  }
  return resolveTheme(own, lib.themes, s.songThemeId);
}

export function scriptureSlides(bible: BibleData, item: Extract<ServiceItem, { type: 'scripture' }>, perSlide: number): Slide[] {
  const ref = validateRef(bible, item.ref);
  if (!ref) return [];
  const verses = getVerses(bible, ref);
  const slides: Slide[] = [];
  const n = Math.max(1, perSlide);
  for (let i = 0; i < verses.length; i += n) {
    const group = verses.slice(i, i + n);
    const first = group[0].n;
    const last = group[group.length - 1].n;
    // Join the verses and carry the words-of-Jesus ranges over into the joined text.
    let text = '';
    const red: [number, number][] = [];
    group.forEach((v, gi) => {
      if (gi) text += ' ';
      if (group.length > 1) text += `${v.n} `;
      for (const [a, b] of redRanges(item.version, ref.book, ref.chapter, v.n, v.text) ?? []) red.push([text.length + a, text.length + b]);
      text += v.text;
    });
    slides.push({
      id: `${item.id}-${first}`,
      kind: 'scripture',
      text,
      ...(red.length ? { red } : {}),
      reference: `${BOOKS[ref.book].name} ${ref.chapter}:${first}${last > first ? '-' + last : ''} ${bible.short ?? item.version}`,
      label: `Verse ${first}${last > first ? '-' + last : ''}`,
    });
  }
  return slides;
}

export function buildSlidesSync(item: ServiceItem, lib: Library, bible?: BibleData): Slide[] {
  switch (item.type) {
    case 'song': {
      const song = lib.songs.find((s) => s.id === item.songId);
      return song ? songSlides(song, lib.settings.showSongFooter) : [];
    }
    case 'scripture':
      return bible ? scriptureSlides(bible, item, lib.settings.versesPerSlide) : [];
    case 'media': {
      const m = lib.media.find((x) => x.id === item.mediaId);
      if (!m || m.kind === 'audio') return [];
      return [{ id: item.id, kind: 'media', label: m.name, media: { url: m.url, kind: m.kind, loop: false, fit: 'contain' } }];
    }
    case 'countdown':
      return [{ id: item.id, kind: 'countdown', label: item.label }];
    case 'slides':
      return item.body
        .split(/^\s*---\s*$/m)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((text, i) => ({ id: `${item.id}-${i}`, kind: 'text' as const, text, label: `Slide ${i + 1}` }));
    case 'giving':
      return [{ id: item.id, kind: 'giving', label: 'Giving', giving: structuredClone(lib.settings.giving) }];
    case 'deck':
      return item.mediaIds.flatMap((id, i) => {
        const m = lib.media.find((x) => x.id === id);
        return m ? [{ id: `${item.id}-${i}`, kind: 'media' as const, label: `Slide ${i + 1}`, media: { url: m.url, kind: 'image' as const, fit: 'contain' as const } }] : [];
      });
    case 'camera':
      return [{ id: item.id, kind: 'camera', label: item.label || 'Camera', camera: { deviceId: item.deviceId, label: item.label } }];
    case 'trivia': {
      // Each question gets two slides: the question, then the answer (shown only when the operator moves on to it).
      const qs = item.questionIds.map((id) => findTrivia(id, lib)).filter((q): q is TriviaQuestion => !!q);
      return qs.flatMap((q, i) => {
        const base = { n: i + 1, total: qs.length, q: q.q, choices: q.choices, answer: q.answer, ref: q.ref, category: q.category };
        return [
          { id: `${item.id}-${q.id}-q`, kind: 'trivia' as const, label: `Question ${i + 1}`, trivia: { ...base, reveal: false }, notes: `Answer: ${q.answer}${q.ref ? ` (${q.ref})` : ''}` },
          { id: `${item.id}-${q.id}-a`, kind: 'trivia' as const, label: `Answer ${i + 1}`, trivia: { ...base, reveal: true } },
        ];
      });
    }
    case 'header':
      return [];
  }
}

export function findTrivia(id: string, lib: Library): TriviaQuestion | undefined {
  return lib.trivia?.find((q) => q.id === id) ?? TRIVIA_BANK.find((q) => q.id === id);
}

/** Whether the church logo shows on this item's slides: the item's own choice, else the branding defaults. */
export function itemShowsLogo(item: ServiceItem, lib: Library): boolean {
  if (item.logo !== undefined) return item.logo;
  const b = lib.settings.branding;
  if (!b) return false;
  if (item.type === 'song') return b.onSongs;
  if (item.type === 'scripture') return b.onScripture;
  if (item.type === 'slides') return b.onSlides;
  if (item.type === 'giving') return b.onGiving;
  if (item.type === 'trivia') return b.onSlides;
  if (item.type === 'deck') return false;
  return false;
}

function finish(item: ServiceItem, lib: Library, slides: Slide[]): Slide[] {
  const logo = itemShowsLogo(item, lib);
  if (!item.notes && !logo) return slides;
  return slides.map((s) => ({ ...s, ...(item.notes ? { notes: s.notes ? `${s.notes}\n${item.notes}` : item.notes } : {}), ...(logo ? { logo: true } : {}) }));
}

export async function buildSlides(item: ServiceItem, lib: Library): Promise<Slide[]> {
  if (item.type === 'scripture' && item.ref.book >= 39) await loadRedLetter();
  if (item.type === 'scripture' && item.version === ESV_ID) await ensureEsvChapter(lib.settings.esvKey ?? '', item.ref.book, item.ref.chapter);
  const slides = item.type === 'scripture' ? buildSlidesSync(item, lib, await loadBible(item.version)) : buildSlidesSync(item, lib);
  return finish(item, lib, slides);
}

export function useItemSlides(item: ServiceItem | null, lib: Library): Slide[] {
  const [slides, setSlides] = useState<Slide[]>(() => (item && item.type !== 'scripture' ? finish(item, lib, buildSlidesSync(item, lib)) : []));
  useEffect(() => {
    let alive = true;
    if (!item) {
      setSlides([]);
      return;
    }
    buildSlides(item, lib).then((s) => alive && setSlides(s));
    return () => {
      alive = false;
    };
  }, [item, lib]);
  return slides;
}
