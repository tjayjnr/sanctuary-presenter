import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { LiveState, ServiceItem, Slide, Theme, TimerState } from '../types';
import { getLib, update, useLib } from '../lib/store';
import { createLiveBus, emptyLive } from '../lib/live';
import { buildSlides, itemTheme, itemTitle } from './itemSlides';
import { ServicePanel } from './ServicePanel';
import { SongsPanel } from './SongsPanel';
import { BiblePanel } from './BiblePanel';
import { MediaPanel } from './MediaPanel';
import { ThemesPanel } from './ThemesPanel';
import { SlideGrid } from './SlideGrid';
import { Monitors } from './Monitors';
import { TimerPanel } from './TimerPanel';
import { OutputsDialog, useOutputs } from './OutputsDialog';
import { Icon } from '../components/Icon';
import { Toasts, toast } from '../components/Toast';
import { parseReference } from '../lib/refparser';
import { useAppearance } from '../lib/appearance';
import { AppearanceDialog } from './AppearanceDialog';
import { AboutDialog, useUpdates } from './AboutDialog';
import { AgentPanel } from '../ai/agent/AgentPanel';

export interface Deck {
  item: ServiceItem;
  slides: Slide[];
  index: number;
  theme: Theme;
  title: string;
  inService: boolean;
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
}

const CtlContext = createContext<Ctl>(null!);
export const useCtl = () => useContext(CtlContext);

type Tab = 'service' | 'songs' | 'bible' | 'media' | 'themes';

export function ControlApp() {
  const lib = useLib();
  const [tab, setTab] = useState<Tab>('service');
  const [selected, setSelected] = useState<Ctl['selected']>(null);
  const [preview, setPreview] = useState<Deck | null>(null);
  const [live, setLive] = useState<Deck | null>(null);
  const [flags, setFlagsState] = useState({ black: false, hideText: false });
  const [timer, setTimer] = useState<TimerState>(emptyLive().timer);
  const [stageMessage, setStageMessage] = useState('');
  const [video, setVideo] = useState<LiveState['video']>({ playing: true, seq: 0 });
  const [outputsOpen, setOutputsOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const updates = useUpdates();
  const outputs = useOutputs();
  useAppearance(lib.settings.uiTheme, lib.settings.uiAccent);

  const makeDeck = useCallback(async (item: ServiceItem, index: number, inService: boolean): Promise<Deck | null> => {
    const l = getLib();
    const slides = await buildSlides(item, l);
    if (!slides.length) return null;
    return { item, slides, index: Math.max(0, Math.min(index, slides.length - 1)), theme: itemTheme(item, l), title: itemTitle(item, l), inService };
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
    setFlagsState((f) => ({ ...f, black: false }));
    setVideo((v) => ({ playing: true, seq: v.seq + 1 }));
    startCountdownIfNeeded(d);
  }, [makeDeck, startCountdownIfNeeded]);

  const previewToLive = useCallback(() => {
    if (!preview) return;
    setLive(preview);
    setFlagsState((f) => ({ ...f, black: false }));
    setVideo((v) => ({ playing: true, seq: v.seq + 1 }));
    startCountdownIfNeeded(preview);
  }, [preview, startCountdownIfNeeded]);

  // Keep decks in sync when songs/themes are edited while live.
  useEffect(() => {
    const refresh = async (d: Deck | null, set: (d: Deck | null) => void) => {
      if (!d) return;
      const nd = await makeDeck(d.item, d.index, d.inService);
      if (nd) set({ ...nd, index: Math.min(d.index, nd.slides.length - 1) });
    };
    refresh(live, setLive);
    refresh(preview, setPreview);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib.songs, lib.themes, lib.settings.songThemeId, lib.settings.scriptureThemeId, lib.settings.versesPerSlide, lib.settings.showSongFooter]);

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

  // ---- Broadcast live state to outputs ----
  const busRef = useRef<ReturnType<typeof createLiveBus> | null>(null);
  const rev = useRef(0);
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
    };
  }, [live, flags, timer, stageMessage, video, lib.settings.outputs]);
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
  };

  const svc = lib.services.find((s) => s.id === lib.currentServiceId);
  const tabs: { id: Tab; label: string; icon: string; key: string }[] = [
    { id: 'service', label: 'Service', icon: 'list', key: 'F1' },
    { id: 'songs', label: 'Songs', icon: 'music', key: 'F2' },
    { id: 'bible', label: 'Bible', icon: 'book', key: 'F3' },
    { id: 'media', label: 'Media', icon: 'image', key: '' },
    { id: 'themes', label: 'Themes', icon: 'palette', key: '' },
  ];
  const activeOutputs = lib.settings.outputs.filter((o) => outputs.open.includes(o.id)).length;

  return (
    <CtlContext.Provider value={ctl}>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark">✦</div>
            <div>
              <div className="brand-name">Sanctuary Presenter</div>
              <div className="brand-sub">{svc ? `${svc.name} · ${new Date(svc.date + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}` : ''}</div>
            </div>
          </div>
          <div className="topbar-center">
            <QuickBible />
          </div>
          <div className="topbar-right">
            <label className="toggle" title="When on, clicking a slide sends it straight to the screen">
              <input type="checkbox" checked={lib.settings.clickGoesLive} onChange={(e) => update((d) => void (d.settings.clickGoesLive = e.target.checked))} />
              <span>Click goes live</span>
            </label>
            {updates.status.state === 'ready' && (
              <button className="btn sm btn-primary update-pill" onClick={() => setAboutOpen(true)} title="A new version is ready to install">
                <Icon name="download" /> Update ready
              </button>
            )}
            <button className={`btn ${aiOpen ? 'on' : ''}`} onClick={() => setAiOpen((o) => !o)} title="AI assistant panel: ask it to build services, add songs and scripture, make slides, themes and fliers (Ctrl+K)">
              <Icon name="wand" /> Assistant
            </button>
            <button className="icon-btn" onClick={() => setAboutOpen(true)} title="About, updates and backup">
              <Icon name="sparkle" />
            </button>
            <button className="icon-btn" onClick={() => setAppearanceOpen(true)} title="Appearance: dark, light, system and more">
              <Icon name="palette" />
            </button>
            <button className={`btn ${activeOutputs ? 'btn-live' : 'btn-primary'}`} onClick={() => setOutputsOpen(true)}>
              <Icon name="monitor" /> {activeOutputs ? `${activeOutputs} screen${activeOutputs > 1 ? 's' : ''} on` : 'Screens'}
            </button>
          </div>
        </header>
        <div className={`main ${aiOpen ? 'with-agent' : ''}`}>
          <aside className="sidebar">
            <nav className="tabs">
              {tabs.map((t) => (
                <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)} title={t.key ? `${t.label} (${t.key})` : t.label}>
                  <Icon name={t.icon} />
                  <span>{t.label}</span>
                </button>
              ))}
            </nav>
            <div className="sidebar-body">
              {tab === 'service' && <ServicePanel />}
              {tab === 'songs' && <SongsPanel />}
              {tab === 'bible' && <BiblePanel />}
              {tab === 'media' && <MediaPanel />}
              {tab === 'themes' && <ThemesPanel />}
            </div>
          </aside>
          <section className="center">
            <SlideGrid />
          </section>
          <aside className="rightcol">
            <Monitors />
            <TimerPanel />
          </aside>
          {aiOpen && <AgentPanel onClose={() => setAiOpen(false)} />}
        </div>
        {aboutOpen && <AboutDialog updates={updates} onClose={() => setAboutOpen(false)} />}
        {appearanceOpen && <AppearanceDialog onClose={() => setAppearanceOpen(false)} />}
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
