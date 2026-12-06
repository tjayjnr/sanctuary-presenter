import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Branding, LiveState, ScreenAlert, TextStyle, ServiceItem, Slide, Theme, TimerState } from '../types';
import { getLib, update, useLib } from '../lib/store';
import { createLiveBus, emptyLive } from '../lib/live';
import { buildSlides, itemTheme, itemTitle } from './itemSlides';
import { ServicePanel } from './ServicePanel';
import { SongsPanel } from './SongsPanel';
import { BiblePanel } from './BiblePanel';
import { MediaPanel } from './MediaPanel';
import { ThemesPanel } from './ThemesPanel';
import { MusicPanel } from './MusicPanel';
import { TriviaPanel } from './TriviaPanel';
import { DesignsPanel } from './designer/DesignsPanel';
import { KidsPanel, useSimpleMode } from './KidsPanel';
import { PlanPanel } from './planner/PlanPanel';
import { RemoteDialog } from './RemoteDialog';
import { LightingDialog, useLightingBridge } from './LightingDialog';
import { useRemoteBridge } from './remote';
import { usePlanReminders } from './planner/Planner';
import { useAutoArchive } from './planner/ArchiveDialog';
import { SlideGrid } from './SlideGrid';
import { Bin } from './Bin';
import { DEFAULT_SIZES, startDrag, usePanelSizes } from './layout';
import { Monitors } from './Monitors';
import { TimerPanel } from './TimerPanel';
import { AlertPanel } from './AlertPanel';
import { CaptionPanel } from './CaptionPanel';
import { useCaptions } from '../lib/captions';
import { logSongUse } from '../lib/usage';
import { today, MOD } from '../lib/util';
import { SermonPanel, sermonToPages } from './SermonPanel';
import { OutputsDialog, toggleOutput, useOutputs } from './OutputsDialog';
import { Icon } from '../components/Icon';
import { Toasts, toast } from '../components/Toast';
import { parseReference } from '../lib/refparser';
import { useAppearance } from '../lib/appearance';
import { AppearanceDialog } from './AppearanceDialog';
import { AboutDialog, useUpdates } from './AboutDialog';
import { AgentPanel } from '../ai/agent/AgentPanel';
import { BrandingDialog, useBranding } from './BrandingDialog';

export interface Deck {
  item: ServiceItem;
  slides: Slide[];
  index: number;
  theme: Theme;
  title: string;
  inService: boolean;
  /** Words of Jesus in red for this deck. */
  red: boolean;
}

export interface Ctl {
  selected: { item: ServiceItem; inService: boolean } | null;
  select(item: ServiceItem, inService: boolean): void;
  preview: Deck | null;
  live: Deck | null;
  toPreview(item: ServiceItem, index: number, inService: boolean): Promise<void>;
  toLive(item: ServiceItem, index: number, inService: boolean): Promise<void>;
  previewToLive(): void;
  setPreviewIndex(i: number): void;
  step(dir: 1 | -1): void;
  flags: { black: boolean; hideText: boolean };
  setFlags(f: Partial<{ black: boolean; hideText: boolean }>): void;
  clearAll(): void;
  timer: TimerState;
  setTimer(t: TimerState): void;
  stageMessage: string;
  setStageMessage(s: string): void;
  video: LiveState['video'];
  setVideo(v: LiveState['video']): void;
  addToService(item: ServiceItem): void;
  openOutputs(): void;
  logoOn: boolean;
  /** Change the text style of the item in preview or live (saved to the service when it is a service item). */
  restyle(which: 'preview' | 'live', style: TextStyle | undefined): void;
  /** Switch words of Jesus in red on or off in preview (and remember the choice). */
  setPreviewRed(on: boolean): void;
  alert: ScreenAlert | null;
  setAlert(a: ScreenAlert | null): void;
  notes: { on: boolean; page: number; pages: string[] };
  setNotes(p: Partial<{ on: boolean; page: number }>): void;
  /** Seconds between automatic slide changes on the live item (0 = off). */
  auto: number;
  setAuto(s: number): void;
  /** Logo settings as they appear on screen right now (null when off). */
  branding: Branding | null;
}

const CtlContext = createContext<Ctl>(null!);
export const useCtl = () => useContext(CtlContext);

type Tab = 'service' | 'songs' | 'bible' | 'media' | 'music' | 'plan' | 'trivia' | 'design' | 'kids' | 'themes';

export function ControlApp() {
  const lib = useLib();
  const [tab, setTab] = useState<Tab>('service');
  const [selected, setSelected] = useState<Ctl['selected']>(null);
  const [preview, setPreview] = useState<Deck | null>(null);
  const [live, setLive] = useState<Deck | null>(null);
  const [flags, setFlagsState] = useState({ black: false, hideText: false });
  const [timer, setTimer] = useState<TimerState>(emptyLive().timer);
  const [stageMessage, setStageMessage] = useState('');
  const [logoOn, setLogoOn] = useState(true);
  const [video, setVideo] = useState<LiveState['video']>({ playing: true, seq: 0 });
  const [alert, setAlert] = useState<ScreenAlert | null>(null);
  const [auto, setAuto] = useState(0);
  const [notesOn, setNotesOn] = useState(false);
  const [notesPage, setNotesPage] = useState(0);
  const [outputsOpen, setOutputsOpen] = useState(false);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const [lightsOpen, setLightsOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [brandingOpen, setBrandingOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const updates = useUpdates();
  const { sizes, set: setSize } = usePanelSizes();
  usePlanReminders();
  const [simple, setSimple] = useSimpleMode();
  useAutoArchive();
  const outputs = useOutputs();
  useAppearance(lib.settings.uiTheme, lib.settings.uiAccent);

  const makeDeck = useCallback(async (item: ServiceItem, index: number, inService: boolean): Promise<Deck | null> => {
    const l = getLib();
    const slides = await buildSlides(item, l);
    if (!slides.length) return null;
    return { item, slides, index: Math.max(0, Math.min(index, slides.length - 1)), theme: itemTheme(item, l), title: itemTitle(item, l), inService, red: l.settings.redLetter };
  }, []);

  const startCountdownIfNeeded = useCallback((deck: Deck) => {
    if (deck.item.type === 'countdown') {
      const it = deck.item;
      setTimer({ running: true, endsAt: Date.now() + it.seconds * 1000, remaining: it.seconds, label: it.label });
    }
  }, []);

  const toPreview = useCallback(async (item: ServiceItem, index: number, inService: boolean) => {
    const d = await makeDeck(item, index, inService);
    if (d) setPreview(d);
  }, [makeDeck]);

  const toLive = useCallback(async (item: ServiceItem, index: number, inService: boolean) => {
    const d = await makeDeck(item, index, inService);
    if (!d) return;
    setLive(d);
    setPreview(d);
    setAuto('loop' in d.item ? d.item.loop ?? 0 : 0);
    setFlagsState((f) => ({ ...f, black: false }));
    setVideo((v) => ({ playing: true, seq: v.seq + 1 }));
    startCountdownIfNeeded(d);
  }, [makeDeck, startCountdownIfNeeded]);

  const previewToLive = useCallback(() => {
    if (!preview) return;
    setLive(preview);
    setAuto('loop' in preview.item ? preview.item.loop ?? 0 : 0);
    setFlagsState((f) => ({ ...f, black: false }));
    setVideo((v) => ({ playing: true, seq: v.seq + 1 }));
    startCountdownIfNeeded(preview);
  }, [preview, startCountdownIfNeeded]);

  const restyle = useCallback(
    (which: 'preview' | 'live', style: TextStyle | undefined) => {
      const deck = which === 'preview' ? preview : live;
      if (!deck || deck.item.type === 'header' || deck.item.type === 'media') return;
      const item = { ...deck.item, style } as ServiceItem;
      const theme = itemTheme(item, getLib());
      const fix = (d: Deck | null) => (d && d.item.id === item.id ? { ...d, item, theme } : d);
      setPreview(fix);
      setLive(fix);
      if (deck.inService)
        update((d) => {
          const s = d.services.find((x) => x.id === d.currentServiceId);
          const it = s?.items.find((x) => x.id === item.id);
          if (it && it.type !== 'header' && it.type !== 'media') (it as { style?: TextStyle }).style = style;
        });
    },
    [preview, live],
  );

  // Keep decks in sync when songs/themes/service items are edited while live.
  useEffect(() => {
    const refresh = async (d: Deck | null, set: (d: Deck | null) => void) => {
      if (!d) return;
      const l = getLib();
      const fresh = d.inService ? l.services.find((s) => s.id === l.currentServiceId)?.items.find((x) => x.id === d.item.id) ?? d.item : d.item;
      const nd = await makeDeck(fresh, d.index, d.inService);
      if (nd) set({ ...nd, red: d.red, index: Math.min(d.index, nd.slides.length - 1) });
    };
    refresh(live, setLive);
    refresh(preview, setPreview);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib.songs, lib.themes, lib.services, lib.media, lib.settings.songThemeId, lib.settings.scriptureThemeId, lib.settings.versesPerSlide, lib.settings.showSongFooter, lib.settings.branding, lib.settings.giving]);

  const step = useCallback(
    (dir: 1 | -1) => {
      if (!live) return;
      const ni = live.index + dir;
      if (ni >= 0 && ni < live.slides.length) {
        setLive({ ...live, index: ni });
        if (preview && preview.item.id === live.item.id) setPreview({ ...live, index: ni });
        return;
      }
      if (!live.inService) return;
      // Move across service items, skipping headers.
      const svc = getLib().services.find((s) => s.id === getLib().currentServiceId);
      if (!svc) return;
      let pos = svc.items.findIndex((x) => x.id === live.item.id);
      while (pos >= 0) {
        pos += dir;
        const next = svc.items[pos];
        if (!next) return;
        if (next.type === 'header') continue;
        makeDeck(next, 0, true).then((d) => {
          if (!d) return;
          const deck = { ...d, index: dir === 1 ? 0 : d.slides.length - 1 };
          setLive(deck);
          setPreview(deck);
          setSelected({ item: next, inService: true });
          setVideo((v) => ({ playing: true, seq: v.seq + 1 }));
          startCountdownIfNeeded(deck);
        });
        return;
      }
    },
    [live, preview, makeDeck, startCountdownIfNeeded],
  );

  const clearAll = useCallback(() => {
    setLive(null);
    setFlagsState({ black: false, hideText: false });
  }, []);

  const addToService = useCallback((item: ServiceItem) => {
    update((d) => {
      const svc = d.services.find((s) => s.id === d.currentServiceId);
      svc?.items.push(item);
    });
    toast(`Added "${itemTitle(item, getLib())}" to ${getLib().services.find((s) => s.id === getLib().currentServiceId)?.name}`);
  }, []);

  const branding = useBranding();
  const svcSermon = lib.services.find((x) => x.id === lib.currentServiceId)?.sermon;
  const sermonPages = useMemo(() => sermonToPages(svcSermon?.notes ?? ''), [svcSermon?.notes]);

  // ---- Broadcast live state to outputs ----
  const busRef = useRef<ReturnType<typeof createLiveBus> | null>(null);
  const rev = useRef(0);
  const captions = useCaptions();
  const liveState: LiveState = useMemo(() => {
    const slide = live ? live.slides[live.index] : null;
    return {
      rev: ++rev.current,
      slide,
      theme: live?.theme ?? null,
      next: live ? live.slides[live.index + 1] ?? null : null,
      itemTitle: live?.title ?? '',
      black: flags.black,
      hideText: flags.hideText,
      timer,
      stageMessage,
      video,
      outputs: lib.settings.outputs,
      branding: logoOn ? branding : null,
      redLetter: live?.red ?? false,
      alert,
      sermon: notesOn && sermonPages.length ? { title: svcSermon?.title ?? '', pages: sermonPages, page: Math.min(notesPage, sermonPages.length - 1) } : null,
      captions,
      song: live?.item.type === 'song' ? (() => {
        const so = lib.songs.find((x) => x.id === (live.item as { songId: string }).songId);
        return so ? { title: so.title, key: so.key } : null;
      })() : null,
    };
  }, [lib.songs, live, flags, timer, stageMessage, video, lib.settings.outputs, branding, logoOn, alert, notesOn, notesPage, sermonPages, svcSermon, captions]);

  // Copyright reporting: note each song that reaches the screen (once per song per day).
  const liveSongId = live?.item.type === 'song' ? live.item.songId : '';
  useEffect(() => {
    if (!liveSongId) return;
    const l = getLib();
    const song = l.songs.find((x) => x.id === liveSongId);
    if (!song || (l.usage ?? []).some((u) => u.songId === song.id && u.date === today())) return;
    const svcName = l.services.find((x) => x.id === l.currentServiceId)?.name ?? '';
    update((d) => void logSongUse(d, song, today(), svcName));
  }, [liveSongId]);

  // Auto-advance (announcement loop): move to the next slide of the live item, back to the first after the last.
  useEffect(() => {
    if (!auto || !live || live.slides.length < 2) return;
    const id = setTimeout(() => {
      const ni = (live.index + 1) % live.slides.length;
      setLive({ ...live, index: ni });
      setPreview((p) => (p && p.item.id === live.item.id ? { ...live, index: ni } : p));
    }, auto * 1000);
    return () => clearTimeout(id);
  }, [auto, live]);
  const stateRef = useRef(liveState);
  stateRef.current = liveState;
  useEffect(() => {
    busRef.current = createLiveBus((m) => {
      if (m.type === 'hello') busRef.current?.send({ type: 'state', state: stateRef.current });
    });
    return () => busRef.current?.close();
  }, []);
  useEffect(() => {
    busRef.current?.send({ type: 'state', state: liveState });
    window.spRemote?.pushLive(liveState);
  }, [liveState]);

  // ---- Keyboard control ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAiOpen((o) => !o);
        return;
      }
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable=true]') || document.querySelector('.modal-backdrop')) return;
      if (['ArrowRight', 'ArrowDown', ' ', 'PageDown'].includes(e.key)) {
        e.preventDefault();
        step(1);
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        step(-1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        previewToLive();
      } else if (e.key.toLowerCase() === 'b') setFlagsState((f) => ({ ...f, black: !f.black }));
      else if (e.key.toLowerCase() === 'c') setFlagsState((f) => ({ ...f, hideText: !f.hideText }));
      else if (e.key === 'Escape') clearAll();
      else if (e.key === 'F1') setTab('service');
      else if (e.key === 'F2') setTab('songs');
      else if (e.key === 'F3') setTab('bible');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, previewToLive, clearAll]);

  const ctl: Ctl = {
    selected,
    select: (item, inService) => setSelected({ item, inService }),
    preview,
    live,
    toPreview,
    toLive,
    previewToLive,
    setPreviewIndex: (i) => preview && setPreview({ ...preview, index: Math.max(0, Math.min(i, preview.slides.length - 1)) }),
    step,
    flags,
    setFlags: (f) => setFlagsState((x) => ({ ...x, ...f })),
    clearAll,
    timer,
    setTimer,
    stageMessage,
    setStageMessage,
    video,
    setVideo,
    addToService,
    openOutputs: () => setOutputsOpen(true),
    logoOn,
    alert,
    setAlert,
    notes: { on: notesOn, page: Math.min(notesPage, Math.max(0, sermonPages.length - 1)), pages: sermonPages },
    setNotes: (p) => {
      if (p.on !== undefined) setNotesOn(p.on);
      if (p.page !== undefined) setNotesPage(Math.max(0, Math.min(p.page, sermonPages.length - 1)));
    },
    auto,
    setAuto,
    restyle,
    setPreviewRed: (on) => {
      if (preview) setPreview({ ...preview, red: on });
      update((d) => void (d.settings.redLetter = on));
    },
    branding: logoOn ? branding : null,
  };

  useRemoteBridge(ctl, lib);
  useLightingBridge(live);
  const svc = lib.services.find((s) => s.id === lib.currentServiceId);
  const tabs = [
    { id: 'service', label: 'Show', icon: 'list', key: 'F1' },
    { id: 'songs', label: 'Songs', icon: 'music', key: 'F2' },
    { id: 'bible', label: 'Bible', icon: 'book', key: 'F3' },
    { id: 'media', label: 'Media', icon: 'image', key: '' },
    { id: 'plan', label: 'Plan', icon: 'calendar', key: '' },
    { id: 'music', label: 'Music', icon: 'headphones', key: '' },
    { id: 'trivia', label: 'Trivia', icon: 'help', key: '' },
    { id: 'design', label: 'Design', icon: 'wand', key: '' },
    { id: 'kids', label: 'Kids', icon: 'sparkle', key: '' },
    { id: 'themes', label: 'Themes', icon: 'palette', key: '' },
  ].filter((t) => !simple || ['service', 'songs', 'bible', 'media', 'kids'].includes(t.id)) as { id: Tab; label: string; icon: string; key: string }[];

  return (
    <CtlContext.Provider value={ctl}>
      <div className="app">
        <header className="toolbar">
          <div className="brand">
            <div className="brand-mark">✦</div>
            <div className="brand-text">
              <div className="brand-name">Sanctuary</div>
              <div className="brand-sub">{svc ? `${svc.name} · ${new Date(svc.date + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}` : ''}</div>
            </div>
          </div>
          <nav className="tool-group">
            {tabs.map((t) => (
              <button key={t.id} className={`tool ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)} title={t.key ? `${t.label} (${t.key})` : t.label}>
                <Icon name={t.icon} size={19} />
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
          <div className="toolbar-center">
            <QuickBible />
          </div>
          <div className="tool-group">
            {(['audience', 'stage'] as const).map((kind) => {
              const o = lib.settings.outputs.find((x) => x.kind === kind);
              const on = !!o && outputs.open.includes(o.id);
              return (
                <button
                  key={kind}
                  className={`tool status ${on ? 'on' : ''}`}
                  disabled={!o}
                  title={on ? `Turn off ${o?.name}` : `Turn on ${o?.name ?? kind}`}
                  onClick={() => o && toggleOutput(o, outputs)}
                >
                  <span className="status-dot" />
                  <span>{kind === 'audience' ? 'Audience' : 'Stage'}</span>
                </button>
              );
            })}
            <button className="tool" onClick={() => setOutputsOpen(true)} title="Screens and outputs">
              <Icon name="monitor" size={19} />
              <span>Screens</span>
            </button>
            <button
              className="tool adv"
              onClick={() => (window.sp?.openBand ? void window.sp.openBand() : window.open(`${location.pathname}#/band`, 'band', 'width=1000,height=720'))}
              title="Worship band toolkit: click, pads and loops in their own window (silent until you switch it on)"
            >
              <Icon name="music" size={19} />
              <span>Band</span>
            </button>
            <button className={`tool adv ${lib.lighting?.on ? 'active' : ''}`} onClick={() => setLightsOpen(true)} title="Stage lighting (DMX over Art-Net or sACN)">
              <Icon name="sun" size={19} />
              <span>Lights</span>
            </button>
            <button className="tool adv" onClick={() => setRemoteOpen(true)} title="Control slides from a phone on the church Wi-Fi">
              <Icon name="phone" size={19} />
              <span>Remote</span>
            </button>
          </div>
          <div className="tool-group">
            <button
              className={`tool adv ${logoOn && branding ? 'active' : ''}`}
              onClick={() => (branding ? setLogoOn(!logoOn) : setBrandingOpen(true))}
              onContextMenu={(e) => (e.preventDefault(), setBrandingOpen(true))}
              title={branding ? `Church logo on screen: ${logoOn ? 'on' : 'off'} (right-click for logo settings)` : 'Set up your church logo'}
            >
              <Icon name="badge" size={19} />
              <span>Logo</span>
            </button>
            <label className="tool adv toggle-tool" title="When on, clicking a slide sends it straight to the screen">
              <input type="checkbox" checked={lib.settings.clickGoesLive} onChange={(e) => update((d) => void (d.settings.clickGoesLive = e.target.checked))} />
              <span>Click live</span>
            </label>
            <button className={`tool adv ${aiOpen ? 'active' : ''}`} onClick={() => setAiOpen((o) => !o)} title={`AI assistant panel: ask it to build services, add songs and scripture, make slides, themes and fliers (${MOD}K)`}>
              <Icon name="wand" size={19} />
              <span>Assistant</span>
            </button>
            <button className="tool adv" onClick={() => setAppearanceOpen(true)} title="Appearance: dark, light, system and more">
              <Icon name="palette" size={19} />
              <span>Look</span>
            </button>
            <button className={`tool ${updates.status.state === 'ready' || updates.status.state === 'manual' ? 'has-update' : ''}`} onClick={() => setAboutOpen(true)} title="About, updates and backup">
              <Icon name={updates.status.state === 'ready' || updates.status.state === 'manual' ? 'download' : 'sparkle'} size={19} />
              <span>{updates.status.state === 'ready' || updates.status.state === 'manual' ? 'Update' : 'About'}</span>
            </button>
          </div>
        </header>
        <div className={`main ${aiOpen ? 'with-agent' : ''}`} style={{ ['--left-w' as string]: `${sizes.left}px`, ['--right-w' as string]: `${sizes.right}px` }}>
          <aside className="sidebar">
            <div className="sidebar-title">{tabs.find((t) => t.id === tab)?.label}</div>
            <div className="sidebar-body">
              {tab === 'service' && <ServicePanel />}
              {tab === 'songs' && <SongsPanel />}
              {tab === 'bible' && <BiblePanel />}
              {tab === 'media' && <MediaPanel />}
              {tab === 'music' && <MusicPanel />}
              {tab === 'trivia' && <TriviaPanel />}
              {tab === 'design' && <DesignsPanel />}
              {tab === 'kids' && <KidsPanel simple={simple} setSimple={setSimple} />}
              {tab === 'plan' && <PlanPanel />}
              {tab === 'themes' && <ThemesPanel />}
            </div>
          </aside>
          <section className="center">
            <div
              className="splitter x left"
              title="Drag to resize (double-click to reset)"
              onPointerDown={(e) => startDrag(e, 'x', sizes.left, 1, (v) => setSize('left', v))}
              onDoubleClick={() => setSize('left', DEFAULT_SIZES.left)}
            />
            <SlideGrid />
            <Bin height={sizes.bin} onResize={(v) => setSize('bin', v)} />
            <div
              className="splitter x right"
              title="Drag to resize (double-click to reset)"
              onPointerDown={(e) => startDrag(e, 'x', sizes.right, -1, (v) => setSize('right', v))}
              onDoubleClick={() => setSize('right', DEFAULT_SIZES.right)}
            />
          </section>
          <aside className="rightcol">
            <Monitors />
            <TimerPanel />
            <SermonPanel />
            <AlertPanel />
            <CaptionPanel />
          </aside>
          {aiOpen && <AgentPanel onClose={() => setAiOpen(false)} />}
        </div>
        {aboutOpen && <AboutDialog updates={updates} onClose={() => setAboutOpen(false)} />}
        {brandingOpen && <BrandingDialog onClose={() => setBrandingOpen(false)} />}
        {appearanceOpen && <AppearanceDialog onClose={() => setAppearanceOpen(false)} />}
        {lightsOpen && <LightingDialog onClose={() => setLightsOpen(false)} />}
        {remoteOpen && <RemoteDialog onClose={() => setRemoteOpen(false)} />}
        {outputsOpen && <OutputsDialog outputs={outputs} onClose={() => setOutputsOpen(false)} />}
        <Toasts />
      </div>
    </CtlContext.Provider>
  );
}

/** Type a reference anywhere ("jn 3 16") and press Enter to put it in preview. */
function QuickBible() {
  const ctl = useCtl();
  const lib = useLib();
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const go = async (live: boolean) => {
    const r = parseReference(q);
    if (!r) {
      setErr('Not a Bible reference');
      return;
    }
    setErr('');
    const ref = r.wholeChapter ? { ...r.ref, verseEnd: 999 } : r.ref;
    const item: ServiceItem = { id: `quick-${Date.now()}`, type: 'scripture', version: lib.settings.bibleVersion, ref };
    ctl.select(item, false);
    if (live) await ctl.toLive(item, 0, false);
    else await ctl.toPreview(item, 0, false);
  };
  return (
    <div className="quick">
      <Icon name="search" />
      <input
        value={q}
        placeholder="Quick scripture: type John 3:16 and press Enter (Shift+Enter = live)"
        onChange={(e) => {
          setQ(e.target.value);
          setErr('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') go(e.shiftKey);
        }}
      />
      {err && <span className="quick-err">{err}</span>}
    </div>
  );
}
