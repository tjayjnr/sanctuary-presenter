// The app actions the assistant can take, in the same spirit as an AI coding agent's tools:
// read tools look things up, edit tools change the library (undoable), and "ask" tools
// (going live, deleting) always wait for the operator to approve.
import type { Library, ServiceItem, Song } from '../../types';
import type { Ctl } from '../../control/ControlApp';
import { getLib, update } from '../../lib/store';
import { uid, today } from '../../lib/util';
import { allThemes, resolveTheme } from '../../lib/themes';
import { BOOKS, formatRef, getVerses, loadBible, searchBible, validateRef } from '../../lib/bible';
import { buildSlides, itemTitle } from '../../control/itemSlides';
import { parseSections } from '../../lib/songs';
import { refFrom, themeFromResult, themeSchema, cleanFlier, flierSchema, type ThemeResult, type FlierSpec } from '../tasks';
import { renderFlier, FLIER_SIZES, type FlierSizeId } from '../flier';
import { generateImage } from '../client';
import { saveImageToMedia } from '../media';
import { UI_THEMES } from '../../lib/appearance';

export type Risk = 'read' | 'edit' | 'ask';

export interface ToolContext {
  ctl: () => Ctl;
  canMakePictures: boolean;
}

export interface ToolDef {
  name: string;
  description: string;
  schema: Record<string, unknown>;
  risk: Risk;
  /** Short human description of this call, shown in the step list and approval card. */
  label(input: Record<string, unknown>): string;
  run(input: Record<string, unknown>, ctx: ToolContext): Promise<{ result: unknown; summary: string }>;
}

// ---------- helpers ----------

type S = Record<string, unknown>;
const obj = (properties: Record<string, S>, required: string[] = []): S => ({ type: 'object', properties, required, additionalProperties: false });
const str = (description: string): S => ({ type: 'string', description });
const int = (description: string): S => ({ type: 'integer', description });
const bool = (description: string): S => ({ type: 'boolean', description });
const arrOf = (items: S, description: string): S => ({ type: 'array', items, description });

class ToolError extends Error {}

function currentService(lib: Library = getLib()) {
  const svc = lib.services.find((s) => s.id === lib.currentServiceId);
  if (!svc) throw new ToolError('No service is open.');
  return svc;
}

/** 1-based index as the operator sees it in the service list. */
function itemAt(index: unknown) {
  const svc = currentService();
  const i = Number(index) - 1;
  const item = svc.items[i];
  if (!item) throw new ToolError(`There is no item ${index} in "${svc.name}" (it has ${svc.items.length} items).`);
  return { svc, item, i };
}

function describeItem(item: ServiceItem, lib: Library, n: number) {
  const base: Record<string, unknown> = { index: n, type: item.type, title: itemTitle(item, lib) };
  if ('notes' in item && item.notes) base.notes = item.notes.slice(0, 200);
  if ('themeId' in item && item.themeId) base.theme_id = item.themeId;
  if (item.type === 'song') base.song_id = item.songId;
  if (item.type === 'scripture') base.version = item.version;
  return base;
}

function songById(id: unknown): Song {
  const s = getLib().songs.find((x) => x.id === id);
  if (!s) throw new ToolError(`No song with id ${id}. Use search_songs to find the id.`);
  return s;
}

function themeExists(id: unknown) {
  if (!allThemes(getLib().themes).some((t) => t.id === id)) throw new ToolError(`No theme with id ${id}. Use list_themes.`);
}

async function scriptureText(reference: string, version?: string) {
  const ref = refFrom(reference);
  if (!ref) throw new ToolError(`"${reference}" is not a Bible reference the app understands.`);
  const v = version || getLib().settings.bibleVersion;
  const bible = await loadBible(v);
  const ok = validateRef(bible, ref);
  if (!ok) throw new ToolError(`${reference} does not exist in ${v}.`);
  return { ref: ok, version: v, verses: getVerses(bible, ok) };
}

function buildItem(input: Record<string, unknown>): ServiceItem {
  const id = uid('it_');
  const notes = input.notes ? String(input.notes) : undefined;
  const themeId = input.theme_id ? String(input.theme_id) : undefined;
  if (themeId) themeExists(themeId);
  switch (input.type) {
    case 'song':
      songById(input.song_id);
      return { id, type: 'song', songId: String(input.song_id), themeId, notes };
    case 'scripture': {
      const ref = refFrom(String(input.reference ?? ''));
      if (!ref) throw new ToolError('scripture items need a valid reference, e.g. "John 3:16-18".');
      return { id, type: 'scripture', version: String(input.version || getLib().settings.bibleVersion), ref, themeId, notes };
    }
    case 'slides': {
      const slides = (input.slides as string[] | undefined)?.map((s) => String(s).trim()).filter(Boolean) ?? [];
      if (!slides.length) throw new ToolError('slides items need at least one slide of text.');
      return { id, type: 'slides', title: String(input.title || 'Slides'), body: slides.join('\n---\n'), themeId, notes };
    }
    case 'header':
      return { id, type: 'header', title: String(input.title || 'Section'), notes };
    case 'countdown':
      return { id, type: 'countdown', seconds: Math.max(10, Math.round(Number(input.minutes || 5) * 60)), label: String(input.title || 'Service starts in'), themeId, notes };
    case 'giving':
      return { id, type: 'giving', themeId, notes };
    case 'media':
      if (!getLib().media.some((m) => m.id === input.media_id)) throw new ToolError(`No media with id ${input.media_id}. Use list_media.`);
      return { id, type: 'media', mediaId: String(input.media_id), notes };
    default:
      throw new ToolError(`Unknown item type ${input.type}.`);
  }
}

const insertAt = (items: ServiceItem[], pos: unknown, add: ServiceItem[]) => {
  const p = pos == null ? items.length : Math.max(0, Math.min(items.length, Number(pos) - 1));
  items.splice(p, 0, ...add);
  return p + 1;
};

// ---------- tools ----------

const itemTypeSchema = {
  type: { type: 'string', enum: ['song', 'scripture', 'slides', 'header', 'countdown', 'media', 'giving'], description: 'Kind of service item. giving = offering slide with the church\'s saved giving details (mobile money, bank, QR codes)' },
  song_id: str('For type song: id from search_songs or create_song'),
  reference: str('For type scripture: e.g. "Psalm 23" or "Romans 8:28-39"'),
  version: str('For scripture: Bible version id (default: the app setting)'),
  title: str('For slides/header/countdown: title or label'),
  slides: arrOf({ type: 'string' }, 'For type slides: text of each slide, a few short lines each'),
  minutes: { type: 'number', description: 'For type countdown: length in minutes' },
  media_id: str('For type media: id from list_media'),
  theme_id: str('Optional theme for this item (from list_themes)'),
  notes: str('Optional notes shown only on the stage display (cues, sermon outline)'),
};

export const TOOLS: ToolDef[] = [
  {
    name: 'get_overview',
    description:
      'See the open service (numbered items), other services, song/theme/media counts, settings, and what is in preview and live right now. Call this first when you need context.',
    schema: obj({}),
    risk: 'read',
    label: () => 'Looked at the service',
    async run(_i, ctx) {
      const lib = getLib();
      const svc = currentService(lib);
      const c = ctx.ctl();
      return {
        summary: `Read "${svc.name}" (${svc.items.length} items)`,
        result: {
          service: { id: svc.id, name: svc.name, date: svc.date, items: svc.items.map((it, i) => describeItem(it, lib, i + 1)) },
          other_services: lib.services.filter((s) => s.id !== svc.id).map((s) => ({ id: s.id, name: s.name, date: s.date, items: s.items.length })),
          library: { songs: lib.songs.length, custom_themes: lib.themes.length, media: lib.media.length },
          settings: {
            bible_version: lib.settings.bibleVersion,
            available_bibles: ['KJV', 'NHEB', 'ASV', 'WBT', 'YLT', 'BBE', ...lib.settings.installedBibles.map((b) => b.id)],
            verses_per_slide: lib.settings.versesPerSlide,
            song_theme_id: lib.settings.songThemeId,
            scripture_theme_id: lib.settings.scriptureThemeId,
            show_song_footer: lib.settings.showSongFooter,
          },
          selected: c.selected ? itemTitle(c.selected.item, lib) : null,
          preview: c.preview ? { title: c.preview.title, slide: c.preview.index + 1, of: c.preview.slides.length } : null,
          live: c.live ? { title: c.live.title, slide: c.live.index + 1, of: c.live.slides.length, black: c.flags.black } : null,
          today: today(),
        },
      };
    },
  },
  {
    name: 'search_songs',
    description: 'Search the song library (includes ~830 public-domain hymns) by title, author or words. Returns ids and first lines.',
    schema: obj({ query: str('Words to search for'), limit: int('Max results, default 10') }, ['query']),
    risk: 'read',
    label: (i) => `Searched songs for "${i.query}"`,
    async run(i) {
      const words = String(i.query).toLowerCase().split(/\s+/).filter(Boolean);
      const scored = getLib()
        .songs.map((s) => {
          const t = s.title.toLowerCase();
          const hay = `${t} ${s.author.toLowerCase()} ${s.text.toLowerCase()}`;
          if (!words.every((w) => hay.includes(w))) return null;
          return { s, score: (t === words.join(' ') ? 10 : 0) + words.filter((w) => t.includes(w)).length * 2 };
        })
        .filter((x): x is { s: Song; score: number } => !!x)
        .sort((a, b) => b.score - a.score)
        .slice(0, Number(i.limit) || 10);
      return {
        summary: `${scored.length} song${scored.length === 1 ? '' : 's'} found`,
        result: scored.map(({ s }) => ({ song_id: s.id, title: s.title, author: s.author, first_line: s.text.split('\n').find((l) => l.trim() && !/^\s*\[/.test(l)) ?? '' })),
      };
    },
  },
  {
    name: 'get_song',
    description: 'Read a song: details, full lyrics in the app format, and how it splits into slides.',
    schema: obj({ song_id: str('Song id') }, ['song_id']),
    risk: 'read',
    label: (i) => `Read song ${getLib().songs.find((s) => s.id === i.song_id)?.title ?? ''}`.trim(),
    async run(i) {
      const s = songById(i.song_id);
      const sections = parseSections(s.text, s.linesPerSlide);
      return {
        summary: `Read "${s.title}"`,
        result: { ...s, sections: sections.map((x) => ({ label: x.label, slides: x.slides.length })) },
      };
    },
  },
  {
    name: 'read_service_item',
    description: 'Read one service item in full, including the text of every slide it produces.',
    schema: obj({ index: int('Item number as shown in get_overview (1-based)') }, ['index']),
    risk: 'read',
    label: (i) => `Read item ${i.index}`,
    async run(i) {
      const lib = getLib();
      const { item } = itemAt(i.index);
      const slides = await buildSlides(item, lib);
      return { summary: `Read "${itemTitle(item, lib)}"`, result: { ...describeItem(item, lib, Number(i.index)), raw: item, slides: slides.map((s) => ({ label: s.label, text: s.text, reference: s.reference })) } };
    },
  },
  {
    name: 'lookup_scripture',
    description: "Get Bible text from the app's own Bibles. Always use this instead of quoting from memory.",
    schema: obj({ reference: str('e.g. "John 3:16-18" or "Psalm 23"'), version: str('Optional Bible version id') }, ['reference']),
    risk: 'read',
    label: (i) => `Looked up ${i.reference}`,
    async run(i) {
      const r = await scriptureText(String(i.reference), i.version ? String(i.version) : undefined);
      return { summary: `${formatRef(r.ref)} ${r.version}`, result: { reference: formatRef(r.ref), version: r.version, verses: r.verses.slice(0, 60) } };
    },
  },
  {
    name: 'search_bible',
    description: 'Find verses containing all the given words (exact word search in one Bible version).',
    schema: obj({ words: str('Words that must all appear'), version: str('Optional version id'), limit: int('Max results, default 15') }, ['words']),
    risk: 'read',
    label: (i) => `Searched the Bible for "${i.words}"`,
    async run(i) {
      const v = String(i.version || getLib().settings.bibleVersion);
      const res = searchBible(await loadBible(v), String(i.words), Number(i.limit) || 15);
      return { summary: `${res.length} verse${res.length === 1 ? '' : 's'} found`, result: res.map((r) => ({ reference: `${BOOKS[r.ref.book].name} ${r.ref.chapter}:${r.ref.verseStart}`, text: r.text })) };
    },
  },
  {
    name: 'list_themes',
    description: 'List slide themes (built-in and custom) with ids, and which are the defaults for songs and scripture.',
    schema: obj({}),
    risk: 'read',
    label: () => 'Listed themes',
    async run() {
      const lib = getLib();
      return {
        summary: 'Listed themes',
        result: {
          default_song_theme: lib.settings.songThemeId,
          default_scripture_theme: lib.settings.scriptureThemeId,
          themes: allThemes(lib.themes).map((t) => ({ theme_id: t.id, name: t.name, category: t.category, built_in: !!t.builtIn, background: t.bg.type })),
        },
      };
    },
  },
  {
    name: 'list_media',
    description: 'List pictures, videos and audio in the media library.',
    schema: obj({}),
    risk: 'read',
    label: () => 'Listed media',
    async run() {
      return { summary: 'Listed media', result: getLib().media.map((m) => ({ media_id: m.id, name: m.name, kind: m.kind })) };
    },
  },
  {
    name: 'preview',
    description: 'Show a service item in the operator preview monitor (not on the projector).',
    schema: obj({ index: int('Item number (1-based)'), slide: int('Slide number, default 1') }, ['index']),
    risk: 'read',
    label: (i) => `Previewed item ${i.index}`,
    async run(i, ctx) {
      const { item } = itemAt(i.index);
      ctx.ctl().select(item, true);
      await ctx.ctl().toPreview(item, Math.max(0, Number(i.slide || 1) - 1), true);
      return { summary: `Previewed "${itemTitle(item, getLib())}"`, result: 'ok' };
    },
  },

  // ----- edits (undoable) -----
  {
    name: 'create_song',
    description:
      'Add a new song to the library. Lyrics format: section headings in brackets on their own line ([Verse 1], [Chorus], [Bridge]); a blank line inside a section starts a new slide; 2-4 lines per slide. Only use lyrics the user gave you or that are public domain; never write copyrighted lyrics from memory.',
    schema: obj(
      { title: str('Title'), author: str('Author(s)'), lyrics: str('Lyrics in the app format'), copyright: str('Copyright line'), ccli: str('CCLI song number'), key: str('Musical key'), arrangement: str('Optional order, e.g. "V1 C V2 C B C"') },
      ['title', 'lyrics'],
    ),
    risk: 'edit',
    label: (i) => `Create song "${i.title}"`,
    async run(i) {
      const song: Song = {
        id: uid('song_'),
        title: String(i.title),
        author: String(i.author ?? ''),
        copyright: String(i.copyright ?? ''),
        ccli: String(i.ccli ?? ''),
        key: String(i.key ?? ''),
        text: String(i.lyrics),
        arrangement: String(i.arrangement ?? ''),
        linesPerSlide: 4,
        updatedAt: Date.now(),
      };
      update((d) => void d.songs.push(song));
      return { summary: `Created song "${song.title}"`, result: { song_id: song.id, slides: parseSections(song.text).reduce((a, s) => a + s.slides.length, 0) } };
    },
  },
  {
    name: 'update_song',
    description: 'Change a song. Only the fields you pass are changed. Pass the full new lyrics when changing lyrics.',
    schema: obj(
      { song_id: str('Song id'), title: str('New title'), author: str('Author'), lyrics: str('Full new lyrics in the app format'), key: str('Key'), arrangement: str('Order, e.g. "V1 C V2 C B C"'), lines_per_slide: int('Max lines per slide (1-8)'), theme_id: str('Theme for this song') },
      ['song_id'],
    ),
    risk: 'edit',
    label: (i) => `Edit song "${getLib().songs.find((s) => s.id === i.song_id)?.title ?? i.song_id}"`,
    async run(i) {
      const s = songById(i.song_id);
      if (i.theme_id) themeExists(i.theme_id);
      update((d) => {
        const x = d.songs.find((y) => y.id === s.id)!;
        if (i.title != null) x.title = String(i.title);
        if (i.author != null) x.author = String(i.author);
        if (i.lyrics != null) x.text = String(i.lyrics);
        if (i.key != null) x.key = String(i.key);
        if (i.arrangement != null) x.arrangement = String(i.arrangement);
        if (i.lines_per_slide != null) x.linesPerSlide = Math.max(1, Math.min(8, Number(i.lines_per_slide)));
        if (i.theme_id != null) x.themeId = String(i.theme_id) || undefined;
        x.updatedAt = Date.now();
      });
      return { summary: `Updated "${String(i.title ?? s.title)}"`, result: 'ok' };
    },
  },
  {
    name: 'add_to_service',
    description: 'Add one or more items to the open service. Each item has a type and the fields for that type. Position is the 1-based place to insert (default: end).',
    schema: obj({ items: arrOf(obj(itemTypeSchema, ['type']), 'Items to add, in order'), position: int('Insert before this item number (default: at the end)') }, ['items']),
    risk: 'edit',
    label: (i) => `Add ${(i.items as unknown[])?.length ?? 0} item(s) to the service`,
    async run(i) {
      const items = ((i.items as Record<string, unknown>[]) ?? []).map(buildItem);
      if (!items.length) throw new ToolError('No items given.');
      let at = 0;
      update((d) => {
        const svc = d.services.find((s) => s.id === d.currentServiceId)!;
        at = insertAt(svc.items, i.position, items);
      });
      const lib = getLib();
      return { summary: `Added ${items.map((x) => `"${itemTitle(x, lib)}"`).join(', ')}`, result: { added_at: at, count: items.length } };
    },
  },
  {
    name: 'update_service_item',
    description: 'Change an item in the open service: title, slide text, scripture reference/version, theme or stage notes.',
    schema: obj(
      { index: int('Item number (1-based)'), title: str('New title'), slides: arrOf({ type: 'string' }, 'New slide texts (slides items only)'), reference: str('New reference (scripture)'), version: str('New Bible version (scripture)'), theme_id: str('Theme id, or empty string for the default'), notes: str('Stage display notes') },
      ['index'],
    ),
    risk: 'edit',
    label: (i) => `Edit item ${i.index}`,
    async run(i) {
      const { i: pos } = itemAt(i.index);
      if (i.theme_id) themeExists(i.theme_id);
      const ref = i.reference != null ? refFrom(String(i.reference)) : null;
      if (i.reference != null && !ref) throw new ToolError(`"${i.reference}" is not a valid reference.`);
      update((d) => {
        const it = d.services.find((s) => s.id === d.currentServiceId)!.items[pos] as Record<string, unknown>;
        if (i.title != null && 'title' in it) it.title = String(i.title);
        if (Array.isArray(i.slides) && it.type === 'slides') it.body = (i.slides as string[]).map((s) => String(s).trim()).filter(Boolean).join('\n---\n');
        if (ref && it.type === 'scripture') it.ref = ref;
        if (i.version != null && it.type === 'scripture') it.version = String(i.version);
        if (i.theme_id != null && it.type !== 'header' && it.type !== 'media') it.themeId = String(i.theme_id) || undefined;
        if (i.notes != null) it.notes = String(i.notes) || undefined;
      });
      return { summary: `Updated item ${i.index}`, result: 'ok' };
    },
  },
  {
    name: 'move_service_item',
    description: 'Move an item in the open service to a new position.',
    schema: obj({ from: int('Current item number'), to: int('New item number') }, ['from', 'to']),
    risk: 'edit',
    label: (i) => `Move item ${i.from} to ${i.to}`,
    async run(i) {
      const { i: from, item } = itemAt(i.from);
      update((d) => {
        const items = d.services.find((s) => s.id === d.currentServiceId)!.items;
        const [x] = items.splice(from, 1);
        items.splice(Math.max(0, Math.min(items.length, Number(i.to) - 1)), 0, x);
      });
      return { summary: `Moved "${itemTitle(item, getLib())}" to ${i.to}`, result: 'ok' };
    },
  },
  {
    name: 'create_service',
    description: 'Create a new service (e.g. next Sunday, a youth night) and open it.',
    schema: obj({ name: str('Name, e.g. "Sunday Service"'), date: str('Date as yyyy-mm-dd') }, ['name', 'date']),
    risk: 'edit',
    label: (i) => `Create service "${i.name}"`,
    async run(i) {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(i.date)) ? String(i.date) : today();
      const id = uid('svc_');
      update((d) => {
        d.services.push({ id, name: String(i.name), date, items: [] });
        d.currentServiceId = id;
      });
      return { summary: `Created and opened "${i.name}" (${date})`, result: { service_id: id } };
    },
  },
  {
    name: 'open_service',
    description: 'Switch the operator to another existing service.',
    schema: obj({ service_id: str('Service id from get_overview') }, ['service_id']),
    risk: 'edit',
    label: (i) => `Open service ${getLib().services.find((s) => s.id === i.service_id)?.name ?? ''}`.trim(),
    async run(i) {
      const s = getLib().services.find((x) => x.id === i.service_id);
      if (!s) throw new ToolError('No such service.');
      update((d) => void (d.currentServiceId = s.id));
      return { summary: `Opened "${s.name}"`, result: 'ok' };
    },
  },
  {
    name: 'create_theme',
    description: 'Design and save a new slide theme. Returns its theme_id. Keep text very readable (strong contrast).',
    schema: themeSchema,
    risk: 'edit',
    label: (i) => `Create theme "${i.name}"`,
    async run(i) {
      const t = themeFromResult(i as unknown as ThemeResult);
      update((d) => void d.themes.unshift(t));
      return { summary: `Created theme "${t.name}"`, result: { theme_id: t.id } };
    },
  },
  {
    name: 'set_default_theme',
    description: 'Set the default theme used for all songs or all scripture.',
    schema: obj({ for: { type: 'string', enum: ['songs', 'scripture'], description: 'Which default' }, theme_id: str('Theme id') }, ['for', 'theme_id']),
    risk: 'edit',
    label: (i) => `Use ${resolveTheme(String(i.theme_id), getLib().themes, '').name} for all ${i.for}`,
    async run(i) {
      themeExists(i.theme_id);
      update((d) => {
        if (i.for === 'scripture') d.settings.scriptureThemeId = String(i.theme_id);
        else d.settings.songThemeId = String(i.theme_id);
      });
      return { summary: `Default ${i.for} theme changed`, result: 'ok' };
    },
  },
  {
    name: 'change_settings',
    description: 'Change app settings. Only pass what should change.',
    schema: obj({
      bible_version: str('Default Bible version id'),
      verses_per_slide: int('Scripture verses per slide (1-6)'),
      show_song_footer: bool('Show title/copyright footer on song slides'),
      click_goes_live: bool('Clicking a slide sends it straight to the screen'),
      ui_theme: { type: 'string', enum: UI_THEMES.map((t) => t.id), description: 'Operator window colour theme' },
    }),
    risk: 'edit',
    label: () => 'Change settings',
    async run(i) {
      update((d) => {
        if (i.bible_version != null) d.settings.bibleVersion = String(i.bible_version);
        if (i.verses_per_slide != null) d.settings.versesPerSlide = Math.max(1, Math.min(6, Number(i.verses_per_slide)));
        if (i.show_song_footer != null) d.settings.showSongFooter = !!i.show_song_footer;
        if (i.click_goes_live != null) d.settings.clickGoesLive = !!i.click_goes_live;
        if (i.ui_theme != null) d.settings.uiTheme = String(i.ui_theme);
      });
      return { summary: 'Settings updated', result: 'ok' };
    },
  },
  {
    name: 'design_flier',
    description:
      'Design an event flier picture and save it to the media library (optionally add it to the service). Use only event facts the user gave. ai_picture adds an AI-painted background (only if available).',
    schema: obj(
      {
        flier: { ...flierSchema, description: 'The flier design' },
        size: { type: 'string', enum: FLIER_SIZES.map((s) => s.id), description: 'screen = 16:9 projector, square/portrait = social posts, story = 9:16' },
        ai_picture: bool('Paint a background picture with AI'),
        add_to_service: bool('Also add it to the open service'),
      },
      ['flier'],
    ),
    risk: 'edit',
    label: (i) => `Design flier "${(i.flier as FlierSpec | undefined)?.headline ?? ''}"`,
    async run(i, ctx) {
      const spec = cleanFlier(i.flier as FlierSpec);
      const size = (FLIER_SIZES.some((s) => s.id === i.size) ? i.size : 'screen') as FlierSizeId;
      let bg: string | null = null;
      if (i.ai_picture && ctx.canMakePictures) {
        const sz = FLIER_SIZES.find((x) => x.id === size)!.imageSize;
        bg = await generateImage(`${spec.imagePrompt}. Background image for a church event flier. No text, no letters, no words, no logos.`, sz).catch(() => null);
      }
      const canvas = await renderFlier(spec, size, bg);
      const mediaId = await saveImageToMedia(`${spec.headline} flier`, canvas.toDataURL('image/png'));
      if (i.add_to_service) update((d) => void d.services.find((s) => s.id === d.currentServiceId)!.items.push({ id: uid('it_'), type: 'media', mediaId }));
      return { summary: `Made flier "${spec.headline}"${i.add_to_service ? ' and added it to the service' : ''}`, result: { media_id: mediaId, ai_picture: !!bg } };
    },
  },
  {
    name: 'set_stage_message',
    description: 'Show a message on the stage display (seen by the preacher and band, not the congregation). Empty text clears it.',
    schema: obj({ text: str('Message') }, ['text']),
    risk: 'edit',
    label: (i) => (i.text ? `Stage message "${i.text}"` : 'Clear stage message'),
    async run(i, ctx) {
      ctx.ctl().setStageMessage(String(i.text));
      return { summary: i.text ? 'Stage message shown' : 'Stage message cleared', result: 'ok' };
    },
  },

  // ----- always ask -----
  {
    name: 'go_live',
    description: 'Put a service item on the projector for the congregation. The operator is always asked first.',
    schema: obj({ index: int('Item number (1-based)'), slide: int('Slide number, default 1') }, ['index']),
    risk: 'ask',
    label: (i) => {
      try {
        return `Show "${itemTitle(itemAt(i.index).item, getLib())}" on the projector`;
      } catch {
        return `Show item ${i.index} on the projector`;
      }
    },
    async run(i, ctx) {
      const { item } = itemAt(i.index);
      ctx.ctl().select(item, true);
      await ctx.ctl().toLive(item, Math.max(0, Number(i.slide || 1) - 1), true);
      return { summary: `"${itemTitle(item, getLib())}" is live`, result: 'ok' };
    },
  },
  {
    name: 'remove_service_items',
    description: 'Remove items from the open service. The operator is always asked first.',
    schema: obj({ indexes: arrOf({ type: 'integer' }, 'Item numbers to remove') }, ['indexes']),
    risk: 'ask',
    label: (i) => {
      const lib = getLib();
      const svc = lib.services.find((s) => s.id === lib.currentServiceId);
      const names = ((i.indexes as number[]) ?? []).map((n) => (svc?.items[n - 1] ? `"${itemTitle(svc.items[n - 1], lib)}"` : `#${n}`));
      return `Remove ${names.join(', ')} from the service`;
    },
    async run(i) {
      const idx = [...new Set((i.indexes as number[]) ?? [])].map((n) => itemAt(n).i).sort((a, b) => b - a);
      update((d) => {
        const items = d.services.find((s) => s.id === d.currentServiceId)!.items;
        for (const p of idx) items.splice(p, 1);
      });
      return { summary: `Removed ${idx.length} item${idx.length === 1 ? '' : 's'}`, result: 'ok' };
    },
  },
  {
    name: 'delete_song',
    description: 'Delete a song from the library. The operator is always asked first.',
    schema: obj({ song_id: str('Song id') }, ['song_id']),
    risk: 'ask',
    label: (i) => `Delete song "${getLib().songs.find((s) => s.id === i.song_id)?.title ?? i.song_id}"`,
    async run(i) {
      const s = songById(i.song_id);
      update((d) => {
        d.songs = d.songs.filter((x) => x.id !== s.id);
        for (const svc of d.services) svc.items = svc.items.filter((it) => !(it.type === 'song' && it.songId === s.id));
      });
      return { summary: `Deleted "${s.title}"`, result: 'ok' };
    },
  },
];

export const toolByName = (name: string) => TOOLS.find((t) => t.name === name);
export { ToolError };
