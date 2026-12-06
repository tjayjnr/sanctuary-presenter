// Shared data model for the control window and every output window.

export type Align = 'left' | 'center' | 'right';
export type VAlign = 'top' | 'middle' | 'bottom';
export type MotionKind = 'aurora' | 'waves' | 'bokeh' | 'stars' | 'rays' | 'embers' | 'flow' | 'clouds' | 'ribbons' | 'snow' | 'grid' | 'leaks' | 'cross';

export interface ThemeBackground {
  type: 'color' | 'gradient' | 'image' | 'video' | 'motion' | 'camera';
  color: string;
  /** Up to three colours used by gradients and motion backgrounds. */
  colors: string[];
  angle: number;
  url?: string;
  motion?: MotionKind;
  /** Camera background: which camera (device id) and its name. */
  deviceId?: string;
  deviceLabel?: string;
  /** 0..1 darkening layer over images/videos so text stays readable. */
  overlay: number;
  blur: number;
}

export interface Theme {
  id: string;
  name: string;
  builtIn?: boolean;
  category: 'lyrics' | 'scripture' | 'any';
  bg: ThemeBackground;
  font: {
    family: string;
    weight: number;
    size: number; // maximum size in px on a 1920x1080 canvas; text shrinks to fit
    color: string;
    lineHeight: number;
    letterSpacing: number;
    uppercase: boolean;
    italic: boolean;
    underline?: boolean;
  };
  align: Align;
  valign: VAlign;
  padding: number;
  shadow: boolean;
  outline: number;
  box: { enabled: boolean; color: string; opacity: number; radius: number };
  ref: { size: number; color: string; position: 'below' | 'top' | 'corner'; uppercase: boolean };
  layout: 'full' | 'lowerThird';
}

export interface Slide {
  id: string;
  kind: 'text' | 'scripture' | 'media' | 'countdown' | 'blank' | 'giving' | 'trivia' | 'camera';
  text?: string;
  label?: string;
  reference?: string;
  media?: { url: string; kind: 'image' | 'video'; loop?: boolean; fit?: 'cover' | 'contain' };
  footer?: string;
  themeId?: string;
  /** Text shown on the stage display only (e.g. chord notes / cues). */
  notes?: string;
  /** Character ranges of the words of Jesus in text (shown in red when switched on). */
  red?: [number, number][];
  /** Show the church logo on this slide (worked out from branding settings and the item). */
  logo?: boolean;
  /** Giving slides: a copy of the giving details at the time the slide was built. */
  giving?: GivingInfo;
  trivia?: TriviaSlide;
  camera?: { deviceId: string; label: string };
}

export interface TriviaQuestion {
  id: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  q: string;
  answer: string;
  /** Multiple-choice options (the answer is one of them). Empty for open questions. */
  choices: string[];
  ref?: string;
  custom?: boolean;
}

/** What a trivia slide shows. */
export interface TriviaSlide {
  n: number;
  total: number;
  q: string;
  choices: string[];
  answer: string;
  ref?: string;
  reveal: boolean;
  category: string;
}

export interface GivingMethod {
  id: string;
  label: string; // e.g. "Zelle", "Bank transfer"
  detail: string; // e.g. account details, one per line
  /** Optional text or link to turn into a QR code. */
  qr?: string;
}

export interface GivingInfo {
  title: string;
  subtitle: string;
  methods: GivingMethod[];
  footer: string;
}

export interface Branding {
  /** Media library id of the logo picture. */
  logoMediaId: string;
  /** Resolved picture address (filled in when broadcasting to outputs). */
  logoUrl?: string;
  churchName: string;
  style: 'logo' | 'bar';
  position: 'left' | 'center' | 'right';
  size: number; // logo height in px on the 1920x1080 canvas
  opacity: number;
  onSongs: boolean;
  onScripture: boolean;
  onSlides: boolean;
  onGiving: boolean;
}

export interface Song {
  id: string;
  title: string;
  author: string;
  copyright: string;
  ccli: string;
  key: string;
  text: string;
  arrangement: string;
  linesPerSlide: number;
  themeId?: string;
  /** Which collection or hymnal the song came from, e.g. "Twi hymns" (used to filter the list). */
  collection?: string;
  /** Hymn number in its collection, if any. */
  number?: string;
  updatedAt: number;
}

export interface BibleRef {
  book: number; // 0-based book index
  chapter: number;
  verseStart: number;
  verseEnd: number;
}

export interface MediaItem {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio';
  url: string;
  /** Set for slide pictures that belong to an imported presentation (hidden from the media list). */
  deck?: string;
}

/** Text changes made for one item on top of its theme (from the editor or while presenting). */
export interface TextStyle {
  family?: string;
  /** Size as a share of the theme's size, e.g. 1.2 = 20% bigger. */
  scale?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  uppercase?: boolean;
  color?: string;
  align?: Align;
}

/** logo: undefined follows the branding settings, true/false overrides them for this item. */
/** Any service item can pick a lighting scene in its `light` field. */
type ServiceItemBase =
  | { id: string; type: 'song'; songId: string; themeId?: string; style?: TextStyle; notes?: string; logo?: boolean }
  | { id: string; type: 'scripture'; version: string; ref: BibleRef; themeId?: string; style?: TextStyle; notes?: string; logo?: boolean }
  | { id: string; type: 'media'; mediaId: string; notes?: string; logo?: boolean }
  | { id: string; type: 'countdown'; seconds: number; label: string; themeId?: string; style?: TextStyle; notes?: string; logo?: boolean }
  | { id: string; type: 'slides'; title: string; body: string; loop?: number; themeId?: string; style?: TextStyle; notes?: string; logo?: boolean }
  | { id: string; type: 'giving'; themeId?: string; style?: TextStyle; notes?: string; logo?: boolean }
  | { id: string; type: 'trivia'; title: string; questionIds: string[]; themeId?: string; style?: TextStyle; notes?: string; logo?: boolean }
  | { id: string; type: 'deck'; title: string; mediaIds: string[]; loop?: number; notes?: string; logo?: boolean }
  | { id: string; type: 'camera'; deviceId: string; label: string; notes?: string; logo?: boolean }
  | { id: string; type: 'header'; title: string; notes?: string; logo?: boolean };
/** A lighting scene id in `light` changes the lights when the item goes live. */
export type ServiceItem = ServiceItemBase & { light?: string };

export interface Service {
  id: string;
  name: string;
  date: string; // yyyy-mm-dd
  items: ServiceItem[];
  /** The preacher's notes for this service; pages separated by a line with --- */
  sermon?: { title: string; speaker?: string; notes: string };
  /** Start time, e.g. 10:00 */
  time?: string;
  /** Rehearsal or sound check, as yyyy-mm-ddThh:mm */
  rehearsal?: string;
  /** Who is serving in which role. */
  team?: Assignment[];
  /** Things to get done before the service. */
  tasks?: PlanTask[];
  /** Notes for the team (dress code, theme, special items). */
  planNotes?: string;
}

export interface Fixture {
  id: string;
  name: string;
  /** DMX start address, 1-512. */
  address: number;
  kind: 'dimmer' | 'rgb' | 'rgbw' | 'drgb' | 'rgbd';
}
export interface LightLevel {
  /** 0-100 */
  intensity: number;
  color: string;
}
export interface LightScene {
  id: string;
  name: string;
  /** Per fixture id. Fixtures not listed use `all`. */
  levels: Record<string, LightLevel>;
  all: LightLevel;
}
export interface Lighting {
  on: boolean;
  protocol: 'artnet' | 'sacn';
  host: string;
  universe: number;
  fixtures: Fixture[];
  scenes: LightScene[];
  /** Fade time in seconds. */
  fade: number;
  master: number;
  /** Change lights as the service moves on. */
  follow: boolean;
  songScene: string;
  scriptureScene: string;
  mediaScene: string;
  current?: string;
}

export interface SongUse {
  songId: string;
  title: string;
  author: string;
  ccli: string;
  /** yyyy-mm-dd */
  date: string;
  service: string;
  publicDomain: boolean;
}

export interface Person {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  roles: string[];
}
export interface Assignment {
  id: string;
  role: string;
  personId: string;
  status: 'asked' | 'confirmed' | 'declined';
}
export interface PlanTask {
  id: string;
  text: string;
  /** yyyy-mm-ddThh:mm; a desktop reminder pops up at this time. */
  due?: string;
  personId?: string;
  done: boolean;
  notified?: boolean;
}
export interface Team {
  people: Person[];
  roles: string[];
  /** Weekly nudge to plan the coming service. */
  weekly?: { on: boolean; day: number; time: string; lastFired?: string };
}

export interface Captions {
  /** Recent finished phrases, oldest first. */
  original: string[];
  translated: string[];
  /** Language name of the translation, e.g. French. */
  lang: string;
  show: 'original' | 'translation' | 'both';
  audience: boolean;
  stage: boolean;
  stream: boolean;
  position: 'bottom' | 'top';
  size: number;
}

export interface OutputConfig {
  id: string;
  name: string;
  kind: 'audience' | 'stage';
  displayId: string;
  enabled: boolean;
  /** Audience outputs only: play video sound from this output. */
  audio: boolean;
  /** Audience outputs only: show lyrics/scripture as a lower third (for livestream). */
  lowerThird: boolean;
}

export interface InstalledBible {
  id: string; // internal id, e.g. "ao-BSB"
  short: string; // shown in references, e.g. "BSB"
  name: string;
  language: string;
  license: string;
  licenseUrl?: string;
  books: number;
}

export interface Settings {
  outputs: OutputConfig[];
  songThemeId: string;
  scriptureThemeId: string;
  bibleVersion: string;
  installedBibles: InstalledBible[];
  versesPerSlide: number;
  clickGoesLive: boolean;
  showSongFooter: boolean;
  /** Operator window colour theme: 'system' follows Windows light/dark. */
  uiTheme: string;
  /** Optional accent colour override for the operator window ('' = theme default). */
  uiAccent: string;
  /** Bible book list order in the Bible tab. */
  bookOrder: 'canonical' | 'alpha';
  /** API key for the ESV (api.esv.org), if the church has one. */
  esvKey?: string;
  /** Show the words of Jesus in red by default. */
  redLetter: boolean;
  branding: Branding;
  giving: GivingInfo;
}

export interface Library {
  version: 1;
  songs: Song[];
  themes: Theme[]; // custom themes only; built-ins live in code
  services: Service[];
  currentServiceId: string;
  media: MediaItem[];
  settings: Settings;
  /** Trivia questions the church wrote itself. */
  trivia?: TriviaQuestion[];
  /** Which bundled hymnal has been merged into the song library. */
  hymnalVersion?: number;
  /** Fliers and graphics made in the designer. */
  designs?: Design[];
  /** Worship team, media team, ushers… for weekly planning. */
  team?: Team;
  /** Songs shown on screen, for copyright (CCLI) reporting. */
  usage?: SongUse[];
  /** Automatic service archive (to a folder or Google Drive). */
  archive?: { mode: 'off' | 'folder' | 'drive'; auto: boolean; done: Record<string, string> };
  /** Stage lighting over Art-Net / sACN. */
  lighting?: Lighting;
  /** Licence details for usage reports. */
  ccliInfo?: { licence: string; streamLicence: string; streams: boolean };
}

export interface DesignLayerBase {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotate?: number;
  opacity?: number;
  hidden?: boolean;
  locked?: boolean;
}
export interface DesignText extends DesignLayerBase {
  kind: 'text';
  text: string;
  font: string;
  size: number;
  weight: number;
  color: string;
  align: 'left' | 'center' | 'right';
  italic?: boolean;
  uppercase?: boolean;
  spacing?: number;
  lineHeight?: number;
  shadow?: boolean;
}
export interface DesignImage extends DesignLayerBase {
  kind: 'image';
  /** A media id, or 'logo' for the church logo. */
  src: string;
  fit: 'cover' | 'contain';
  radius?: number;
}
export interface DesignShape extends DesignLayerBase {
  kind: 'shape';
  shape: 'rect' | 'ellipse' | 'line';
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
}
export type DesignLayer = DesignText | DesignImage | DesignShape;

export interface Design {
  id: string;
  name: string;
  w: number;
  h: number;
  bg: { type: 'color' | 'gradient' | 'image'; colors: string[]; angle?: number; mediaId?: string; dim?: number };
  layers: DesignLayer[];
  updated: number;
}

export interface TimerState {
  /** When running: epoch ms at which the timer hits zero. */
  endsAt: number | null;
  /** When paused/stopped: remaining seconds. */
  remaining: number;
  running: boolean;
  label: string;
}

export interface LiveState {
  rev: number;
  slide: Slide | null;
  theme: Theme | null;
  next: Slide | null;
  itemTitle: string;
  black: boolean;
  hideText: boolean;
  timer: TimerState;
  stageMessage: string;
  video: { playing: boolean; seq: number };
  outputs: OutputConfig[];
  /** Church logo settings with the picture address resolved; null when the logo is switched off. */
  branding: Branding | null;
  /** Show the words of Jesus in red on the live slide. */
  redLetter: boolean;
  /** Message shown over everything on the audience screens (nursery call, emergency…). */
  alert: ScreenAlert | null;
  /** Sermon notes on the stage display (null when off). */
  sermon: { title: string; pages: string[]; page: number } | null;
  /** Live captions of what is being said, optionally translated. */
  captions?: Captions | null;
  /** The song on screen (for the band toolkit). */
  song?: { title: string; key: string } | null;
}

export interface ScreenAlert {
  text: string;
  style: 'banner' | 'ticker' | 'full';
  tone: 'info' | 'urgent';
}

export interface ScreenInfo {
  id: string;
  label: string;
  width: number;
  height: number;
  primary: boolean;
  isControl: boolean;
  index: number;
}

export interface UpdateStatus {
  state: 'idle' | 'checking' | 'none' | 'downloading' | 'ready' | 'manual' | 'error' | 'unavailable';
  version?: string;
  /** For 'manual' (Mac): where to download the new version. */
  url?: string;
  percent?: number;
  message?: string;
}

declare global {
  const __APP_VERSION__: string;
  interface Window {
    sp?: {
      isElectron: true;
      platform: string;
      loadStore(): Promise<Library | null>;
      saveStore(d: Library): Promise<boolean>;
      importMedia(): Promise<{ name: string; kind: MediaItem['kind']; url: string }[]>;
      openTextFiles(opts?: { title?: string; filters?: { name: string; extensions: string[] }[] }): Promise<{ name: string; text: string }[]>;
      saveTextFile(defaultName: string, text: string): Promise<boolean>;
      openBand?(): Promise<void>;
      listScreens(): Promise<ScreenInfo[]>;
      openOutput(cfg: { id: string; kind: string; displayId: string; name: string }): Promise<{ fullscreen: boolean }>;
      closeOutput(id: string): Promise<void>;
      listOpenOutputs(): Promise<string[]>;
      onScreensChanged(cb: (s: ScreenInfo[]) => void): () => void;
      onOutputClosed(cb: (id: string) => void): () => void;
      getText(url: string, token?: string): Promise<string>;
      saveBible(id: string, json: string): Promise<boolean>;
      loadBible(id: string): Promise<string | null>;
      deleteBible(id: string): Promise<boolean>;
      appVersion(): Promise<string>;
      updateStatus(): Promise<UpdateStatus>;
      checkForUpdates(): Promise<UpdateStatus>;
      installUpdate(): Promise<void>;
      onUpdateStatus(cb: (s: UpdateStatus) => void): () => void;
    };
  }
}
