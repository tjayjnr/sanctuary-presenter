// What the assistant can do: one entry per tool, each with its instructions, the JSON shape it
// must answer in, and a converter that turns the answer into app data (songs, slides, themes...).
// Converters are pure so they can be unit-tested without calling an AI service.
import type { BibleRef, ServiceItem, Theme } from '../types';
import { FONTS, BUILTIN_THEMES } from '../lib/themes';
import { parseReference } from '../lib/refparser';
import { uid, clamp } from '../lib/util';
import type { AIPrefs } from './client';

// ---------- schema helpers (all fields required, no extras: works for Claude and OpenAI strict mode) ----------

type S = Record<string, unknown>;
const str = (description?: string): S => ({ type: 'string', ...(description ? { description } : {}) });
const num = (description?: string): S => ({ type: 'number', ...(description ? { description } : {}) });
const bool = (): S => ({ type: 'boolean' });
const en = (values: string[], description?: string): S => ({ type: 'string', enum: values, ...(description ? { description } : {}) });
const arr = (items: S, description?: string): S => ({ type: 'array', items, ...(description ? { description } : {}) });
const obj = (properties: Record<string, S>): S => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

export function systemPrompt(p: Pick<AIPrefs, 'churchName' | 'churchNotes'>, task: string) {
  return [
    `You are the built-in assistant inside Sanctuary Presenter, presentation software used to run worship services${p.churchName ? ` at ${p.churchName}` : ''}.`,
    'You help the church media team prepare what goes on the projector: slides, song lyrics, sermon outlines, scripture, fliers and visual themes.',
    'Write for a Christian congregation: warm, clear, reverent and faithful to the Bible. Keep on-screen text short enough to read from the back of the room.',
    'When you cite scripture, give accurate references (book chapter:verse). Do not make up verses or quote Bible text from memory; the app fills in verse text from its own Bibles.',
    p.churchNotes ? `About this church: ${p.churchNotes}` : '',
    '',
    task,
  ]
    .filter((l) => l !== '')
    .join('\n');
}

// ---------- 1. Slides ----------

export interface SlidesResult {
  title: string;
  slides: { text: string }[];
}
export const slidesSchema = obj({
  title: str('Short title for this set of slides'),
  slides: arr(obj({ text: str('On-screen text. Up to about 4 short lines. Use line breaks between lines.') })),
});
export const slidesTask =
  'Create presentation slides from the request. Each slide holds one idea in a few short lines (no bullet symbols unless asked). Start with a title slide when it helps. Usually 3 to 10 slides.';

export function slidesToItem(r: SlidesResult): Extract<ServiceItem, { type: 'slides' }> {
  const body = r.slides
    .map((s) => s.text.trim())
    .filter(Boolean)
    .join('\n---\n');
  return { id: uid('it_'), type: 'slides', title: r.title.trim() || 'Slides', body };
}

// ---------- 2. Lyrics formatting ----------

export interface LyricsResult {
  title: string;
  author: string;
  sections: { label: string; slides: { lines: string[] }[] }[];
}
export const lyricsSchema = obj({
  title: str('Song title, or empty if unknown'),
  author: str('Songwriter(s), or empty if not given'),
  sections: arr(
    obj({
      label: str('Section name such as Verse 1, Pre-Chorus, Chorus, Bridge, Tag, Intro, Ending'),
      slides: arr(obj({ lines: arr(str(), 'Lines on one slide, usually 2 to 4') })),
    }),
  ),
});
export const lyricsTask = [
  'Format the song lyrics given by the user for projection.',
  'Use ONLY the words the user pasted. Never add, rewrite or complete lyrics from memory. If the paste is incomplete, keep it incomplete.',
  'Remove chords, tabs, page numbers, copyright footers, repeat markers like "x2" (write the lines out only if the user asked), and stray symbols.',
  'Label each section (Verse 1, Chorus, Bridge...). Write a repeated chorus only once unless the user asks otherwise.',
  'Split each section into slides of 2 to 4 lines that break at natural phrase ends. Use sentence case with a capital at the start of each line. Remove line-ending commas and full stops; keep ? and !.',
].join('\n');

export function lyricsToText(r: LyricsResult): string {
  return r.sections
    .map((s) => {
      const slides = s.slides.map((sl) => sl.lines.map((l) => l.trim()).filter(Boolean).join('\n')).filter(Boolean);
      return slides.length ? `[${s.label.trim() || 'Verse'}]\n${slides.join('\n\n')}` : '';
    })
    .filter(Boolean)
    .join('\n\n');
}

// ---------- 3. Sermon outline ----------

export interface SermonResult {
  title: string;
  bigIdea: string;
  mainScripture: string;
  points: { heading: string; scripture: string; summary: string }[];
  application: string;
  prayer: string;
}
export const sermonSchema = obj({
  title: str('Sermon title'),
  bigIdea: str('One-sentence main idea'),
  mainScripture: str('Main Bible passage reference, e.g. John 15:1-8'),
  points: arr(
    obj({
      heading: str('Short point heading for the screen (max ~8 words)'),
      scripture: str('Supporting Bible reference for this point, or empty'),
      summary: str('2-4 sentence explanation for the preacher (not shown on screen)'),
    }),
  ),
  application: str('How the congregation can live this out this week'),
  prayer: str('Short closing prayer'),
});
export const sermonTask =
  'Write a clear, biblically faithful sermon outline from the request. Usually 3 points. Headings are for the screen; summaries are notes for the preacher.';

export function sermonOutlineText(r: SermonResult): string {
  const lines = [r.title.toUpperCase(), `Text: ${r.mainScripture}`, `Big idea: ${r.bigIdea}`, ''];
  r.points.forEach((p, i) => {
    lines.push(`${i + 1}. ${p.heading}${p.scripture ? ` (${p.scripture})` : ''}`, `   ${p.summary}`, '');
  });
  lines.push(`Application: ${r.application}`, '', `Prayer: ${r.prayer}`);
  return lines.join('\n');
}

export function refFrom(text: string): BibleRef | null {
  const f = text ? parseReference(text) : null;
  if (!f) return null;
  return f.wholeChapter ? { ...f.ref, verseEnd: 999 } : f.ref;
}

/** Service items for a sermon: header, main passage, point slides (with the outline on the stage display). */
export function sermonToItems(r: SermonResult, bibleVersion: string): ServiceItem[] {
  const notes = sermonOutlineText(r);
  const items: ServiceItem[] = [{ id: uid('it_'), type: 'header', title: `Sermon: ${r.title}` }];
  const main = refFrom(r.mainScripture);
  if (main) items.push({ id: uid('it_'), type: 'scripture', version: bibleVersion, ref: main, notes });
  const slides = [`${r.title}\n${r.mainScripture}`, ...r.points.map((p) => (p.scripture ? `${p.heading}\n${p.scripture}` : p.heading))];
  items.push({ id: uid('it_'), type: 'slides', title: `${r.title} (points)`, body: slides.join('\n---\n'), notes });
  for (const p of r.points) {
    const ref = refFrom(p.scripture);
    if (ref) items.push({ id: uid('it_'), type: 'scripture', version: bibleVersion, ref, notes });
  }
  return items;
}

// ---------- 4. Scripture finder ----------

export interface ScriptureResult {
  references: { reference: string; reason: string }[];
}
export const scriptureSchema = obj({
  references: arr(obj({ reference: str('Exact reference, e.g. Romans 8:28 or Psalm 23:1-4'), reason: str('One short line on why it fits') })),
});
export const scriptureTask =
  'Suggest Bible passages that fit the request (a topic, a half-remembered verse, an occasion). Give 5 to 10 of the most fitting passages, best first. Keep each passage short enough for a few slides (usually 1 to 6 verses). References only; the app shows the text.';

export function scriptureRefs(r: ScriptureResult): { ref: BibleRef; reference: string; reason: string }[] {
  const out: { ref: BibleRef; reference: string; reason: string }[] = [];
  for (const x of r.references) {
    const ref = refFrom(x.reference);
    if (ref) out.push({ ref, reference: x.reference, reason: x.reason });
  }
  return out;
}

// ---------- 5. Flier ----------

export const FLIER_STYLES = ['modern', 'elegant', 'bold', 'warm', 'minimal'] as const;
export type FlierStyle = (typeof FLIER_STYLES)[number];
export interface FlierSpec {
  headline: string;
  subheadline: string;
  date: string;
  time: string;
  location: string;
  details: string[];
  callToAction: string;
  style: FlierStyle;
  font: string;
  colors: { background1: string; background2: string; accent: string; text: string };
  imagePrompt: string;
}
const hex = (d: string) => str(`${d} as a hex colour like #1a2b3c`);
export const flierSchema = obj({
  headline: str('Big event name, 2-6 words'),
  subheadline: str('Short tagline or theme scripture, or empty'),
  date: str('Date as people would say it, e.g. Sunday, 14 December, or empty'),
  time: str('Time, e.g. 10:00 AM, or empty'),
  location: str('Venue, or empty'),
  details: arr(str(), 'Up to 4 short extra lines (speakers, activities, dress code...)'),
  callToAction: str('Short line like "All are welcome" or "Register at the welcome desk", or empty'),
  style: en([...FLIER_STYLES]),
  font: en(FONTS.slice(0, 6), 'Headline font'),
  colors: obj({ background1: hex('Main background'), background2: hex('Second background colour for a gradient'), accent: hex('Accent'), text: hex('Text colour with strong contrast') }),
  imagePrompt: str('Description of a background picture (no words or letters in it) that suits the event'),
});
export const flierTask =
  'Design a church event flier from the request. Use only facts the user gave (date, time, place, speakers); leave a field empty rather than invent it. Pick colours with strong contrast so text is easy to read.';

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
export function safeHex(v: string, fallback: string) {
  return HEX.test(v?.trim() ?? '') ? v.trim() : fallback;
}

export function cleanFlier(f: FlierSpec): FlierSpec {
  return {
    ...f,
    style: (FLIER_STYLES as readonly string[]).includes(f.style) ? f.style : 'modern',
    font: FONTS.includes(f.font) ? f.font : 'Montserrat',
    details: (f.details ?? []).filter(Boolean).slice(0, 4),
    colors: {
      background1: safeHex(f.colors?.background1, '#14112b'),
      background2: safeHex(f.colors?.background2, '#3b2a6e'),
      accent: safeHex(f.colors?.accent, '#f2c14e'),
      text: safeHex(f.colors?.text, '#ffffff'),
    },
  };
}

// ---------- 6. Theme ----------

export interface ThemeResult {
  name: string;
  category: 'lyrics' | 'scripture' | 'any';
  background: { type: 'color' | 'gradient' | 'motion'; colors: string[]; angle: number; motion: 'aurora' | 'waves' | 'bokeh' | 'stars' | 'rays' | 'embers' | 'flow' | 'clouds' | 'ribbons' | 'snow' | 'grid' | 'leaks' | 'cross' };
  font: { family: string; weight: number; size: number; color: string; uppercase: boolean; italic: boolean; lineHeight: number };
  align: 'left' | 'center' | 'right';
  valign: 'top' | 'middle' | 'bottom';
  shadow: boolean;
  box: { enabled: boolean; color: string; opacity: number };
  referenceColor: string;
}
export const themeSchema = obj({
  name: str('Theme name, 1-4 words'),
  category: en(['lyrics', 'scripture', 'any']),
  background: obj({
    type: en(['color', 'gradient', 'motion'], 'motion = gently animated background'),
    colors: arr(str('hex colour'), 'Exactly 3 hex colours (dark to light usually)'),
    angle: num('Gradient angle in degrees, 0-360'),
    motion: en(['aurora', 'waves', 'bokeh', 'stars', 'rays', 'embers', 'flow', 'clouds', 'ribbons', 'snow', 'grid', 'leaks', 'cross'], 'Used when type is motion'),
  }),
  font: obj({
    family: en(FONTS),
    weight: num('400 to 800'),
    size: num('Maximum text size in px on a 1920x1080 slide, 60 to 140'),
    color: str('hex colour'),
    uppercase: bool(),
    italic: bool(),
    lineHeight: num('1.0 to 1.5'),
  }),
  align: en(['left', 'center', 'right']),
  valign: en(['top', 'middle', 'bottom']),
  shadow: bool(),
  box: obj({ enabled: bool(), color: str('hex colour'), opacity: num('0 to 1') }),
  referenceColor: str('hex colour for scripture references'),
});
export const themeTask =
  'Design a slide theme for worship lyrics or scripture from the request. Text must stay very readable on a projector: strong contrast, not too thin. Motion backgrounds should be calm.';

export function themeFromResult(r: ThemeResult): Theme {
  const base = structuredClone(BUILTIN_THEMES.find((t) => t.id === 'th_midnight') ?? BUILTIN_THEMES[0]);
  const colors = (r.background?.colors ?? []).map((c, i) => safeHex(c, base.bg.colors[i] ?? '#000000'));
  while (colors.length < 3) colors.push(colors[colors.length - 1] ?? '#000000');
  const motions = ['aurora', 'waves', 'bokeh', 'stars', 'rays', 'embers', 'flow', 'clouds', 'ribbons', 'snow', 'grid', 'leaks', 'cross'] as const;
  return {
    ...base,
    id: uid('th_'),
    name: (r.name || 'AI theme').slice(0, 40),
    builtIn: false,
    category: ['lyrics', 'scripture', 'any'].includes(r.category) ? r.category : 'any',
    bg: {
      ...base.bg,
      type: ['color', 'gradient', 'motion'].includes(r.background?.type) ? r.background.type : 'gradient',
      color: colors[0],
      colors: colors.slice(0, 3),
      angle: clamp(Number(r.background?.angle) || 135, 0, 360),
      motion: motions.includes(r.background?.motion) ? r.background.motion : 'aurora',
    },
    font: {
      ...base.font,
      family: FONTS.includes(r.font?.family) ? r.font.family : base.font.family,
      weight: clamp(Math.round((Number(r.font?.weight) || 700) / 100) * 100, 300, 900),
      size: clamp(Number(r.font?.size) || 96, 48, 160),
      color: safeHex(r.font?.color, '#ffffff'),
      uppercase: !!r.font?.uppercase,
      italic: !!r.font?.italic,
      lineHeight: clamp(Number(r.font?.lineHeight) || 1.25, 0.9, 1.8),
    },
    align: ['left', 'center', 'right'].includes(r.align) ? r.align : 'center',
    valign: ['top', 'middle', 'bottom'].includes(r.valign) ? r.valign : 'middle',
    shadow: !!r.shadow,
    box: { ...base.box, enabled: !!r.box?.enabled, color: safeHex(r.box?.color, '#000000'), opacity: clamp(Number(r.box?.opacity) || 0.5, 0, 1) },
    ref: { ...base.ref, color: safeHex(r.referenceColor, base.ref.color) },
  };
}

// ---------- 7. Ask anything ----------

export const askTask =
  'Answer the media team\'s question helpfully and briefly. You can help with service planning, worship set ideas, announcements wording, prayers, devotionals, and how to use presentation software. Use plain text with short paragraphs or simple lists.';
