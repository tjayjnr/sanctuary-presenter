// Worship band toolkit window: click, pads and loops on one tempo. Opened on purpose from the
// toolbar, silent until the master switch is turned on, and it never switches itself on.
import { useEffect, useRef, useState } from 'react';
import { BandEngine, KEYS, LOOP_STYLES, micEnergy, parseKey, type EngineState, type LoopStyle } from './engine';
import { estimateTempo, median, onsetEnvelope, tapTempo } from './tempo';
import { useLiveState } from '../output/OutputApp';
import { MultitrackCard } from './MultitrackCard';

const PREFS = 'sanctuary-band';
type Mode = 'manual' | 'auto';
interface Prefs extends Omit<EngineState, 'bpm'> {
  bpm: number;
  mode: Mode;
  followSong: boolean;
  mic: string;
}
const DEFAULTS: Prefs = {
  bpm: 72,
  beats: 4,
  master: 0.8,
  click: { on: true, volume: 0.6, accent: true },
  pad: { on: false, volume: 0.6, key: 'G', minor: false, warmth: 0.6 },
  loop: { on: false, volume: 0.7, style: 'simple' },
  mode: 'manual',
  followSong: true,
  mic: '',
};
function load(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) || '{}');
    return { ...DEFAULTS, ...p, click: { ...DEFAULTS.click, ...p.click }, pad: { ...DEFAULTS.pad, ...p.pad }, loop: { ...DEFAULTS.loop, ...p.loop } };
  } catch {
    return DEFAULTS;
  }
}

export function BandApp() {
  const [p, setP] = useState<Prefs>(load);
  const [on, setOn] = useState(false); // master: always off when the window opens
  const [beat, setBeat] = useState(-1);
  const [detected, setDetected] = useState<{ bpm: number; confidence: number } | null>(null);
  const [hold, setHold] = useState(false);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [err, setErr] = useState('');
  const engine = useRef<BandEngine | null>(null);
  const taps = useRef<number[]>([]);
  const live = useLiveState();
  const song = live.song;

  useEffect(() => {
    document.title = 'Band toolkit';
    localStorage.setItem(PREFS, JSON.stringify(p));
    engine.current?.apply(p);
  }, [p]);

  // Follow the key of the song on screen.
  useEffect(() => {
    if (!p.followSong || !song?.key) return;
    const k = parseKey(song.key);
    if (k && (k.key !== p.pad.key || k.minor !== p.pad.minor)) setP((x) => ({ ...x, pad: { ...x.pad, key: k.key, minor: k.minor } }));
  }, [song?.key, p.followSong]); // eslint-disable-line react-hooks/exhaustive-deps

  const master = (v: boolean) => {
    setErr('');
    if (v) {
      const e = new BandEngine(p);
      e.onBeat = (b, at) => {
        const ms = Math.max(0, (at - e.ctx.currentTime) * 1000);
        setTimeout(() => setBeat(b), ms);
      };
      e.start();
      engine.current = e;
    } else {
      engine.current?.close();
      engine.current = null;
      setBeat(-1);
    }
    setOn(v);
  };
  useEffect(() => () => engine.current?.close(), []);

  // Automatic tempo: listen to the room and follow the singers and band.
  useEffect(() => {
    if (!on || p.mode !== 'auto') return;
    let stop: (() => void) | null = null;
    let alive = true;
    const energy: number[] = [];
    const recent: number[] = [];
    const RATE = 100;
    micEnergy(p.mic || undefined, (e) => {
      energy.push(e);
      if (energy.length > RATE * 8) energy.shift();
    })
      .then((s) => (alive ? (stop = s) : s()))
      .catch((e) => setErr(`Microphone: ${(e as Error).message}`));
    const id = setInterval(() => {
      const r = estimateTempo(onsetEnvelope(energy), RATE);
      if (!r || r.confidence < 0.15) return setDetected(r);
      recent.push(r.bpm);
      if (recent.length > 5) recent.shift();
      const m = Math.round(median(recent));
      setDetected({ bpm: m, confidence: r.confidence });
      if (!hold) setP((x) => (Math.abs(x.bpm - m) >= 1 ? { ...x, bpm: x.bpm + Math.max(-4, Math.min(4, m - x.bpm)) } : x));
    }, 1000);
    return () => {
      alive = false;
      clearInterval(id);
      stop?.();
    };
  }, [on, p.mode, p.mic, hold]);

  useEffect(() => {
    if (p.mode !== 'auto') return;
    navigator.mediaDevices?.enumerateDevices().then((d) => setMics(d.filter((x) => x.kind === 'audioinput'))).catch(() => {});
  }, [p.mode]);

  const set = (x: Partial<Prefs>) => setP((o) => ({ ...o, ...x }));
  const bpm = (v: number) => set({ bpm: Math.max(40, Math.min(220, Math.round(v))) });
  const tap = () => {
    const now = performance.now();
    taps.current = [...taps.current.slice(-8), now];
    const t = tapTempo(taps.current);
    if (t) bpm(t);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea')) return;
      if (e.key === 't' || e.key === 'T') tap();
      if (e.key === 'ArrowUp') bpm(p.bpm + 1);
      if (e.key === 'ArrowDown') bpm(p.bpm - 1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const style = LOOP_STYLES.find((s) => s.id === p.loop.style)!;
  return (
    <div className={`band ${on ? 'on' : ''}`}>
      <header className="band-top">
        <div>
          <h1>Band toolkit</h1>
          <p className="muted small">{song ? `On screen: ${song.title}${song.key ? ` · key ${song.key}` : ''}` : 'No song on screen'}</p>
        </div>
        <div className="grow" />
        <button className={`band-master ${on ? 'on' : ''}`} onClick={() => master(!on)} aria-pressed={on}>
          <span className="band-led" /> {on ? 'Sound ON' : 'Sound OFF'}
        </button>
      </header>
      {!on && <div className="band-note">Everything here is silent until you turn Sound on. It never starts by itself.</div>}
      {err && <div className="band-note err">{err}</div>}
      <main className="band-grid">
        <section className="band-card tempo">
          <div className="band-head">
            <h2>Tempo</h2>
            <div className="seg">
              <button className={p.mode === 'manual' ? 'active' : ''} onClick={() => set({ mode: 'manual' })}>Manual</button>
              <button className={p.mode === 'auto' ? 'active' : ''} onClick={() => set({ mode: 'auto' })}>Automatic</button>
            </div>
          </div>
          <div className="band-bpm">
            <button className="band-round" onClick={() => bpm(p.bpm - 1)} aria-label="Slower">−</button>
            <div>
              <input type="number" value={p.bpm} onChange={(e) => bpm(Number(e.target.value))} aria-label="Beats per minute" />
              <span>BPM</span>
            </div>
            <button className="band-round" onClick={() => bpm(p.bpm + 1)} aria-label="Faster">+</button>
          </div>
          <div className="band-beats">
            {Array.from({ length: p.beats }, (_, i) => <span key={i} className={`${beat === i ? 'hit' : ''} ${i === 0 ? 'one' : ''}`} />)}
          </div>
          {p.mode === 'manual' ? (
            <div className="band-row">
              <button className="band-tap" onClick={tap}>TAP</button>
              <button className="btn sm" onClick={() => bpm(p.bpm / 2)}>½</button>
              <button className="btn sm" onClick={() => bpm(p.bpm * 2)}>×2</button>
            </div>
          ) : (
            <>
              <div className="band-row">
                <select value={p.mic} onChange={(e) => set({ mic: e.target.value })} aria-label="Microphone">
                  <option value="">Default microphone</option>
                  {mics.map((m) => <option key={m.deviceId} value={m.deviceId}>{m.label || 'Microphone'}</option>)}
                </select>
                <button className={`btn sm ${hold ? 'btn-live' : ''}`} onClick={() => setHold(!hold)}>{hold ? 'Held' : 'Hold tempo'}</button>
              </div>
              <p className="muted small">
                {!on ? 'Turn Sound on to start listening.' : detected ? `Hearing about ${detected.bpm} BPM (${Math.round(detected.confidence * 100)}% sure). Loops and click follow it.` : 'Listening for the beat…'}
                {' '}If it locks to half or double speed, use ½ or ×2.
              </p>
              <div className="band-row">
                <button className="btn sm" onClick={() => bpm(p.bpm / 2)}>½</button>
                <button className="btn sm" onClick={() => bpm(p.bpm * 2)}>×2</button>
              </div>
            </>
          )}
          <div className="band-row">
            <span className="muted small">Beats per bar</span>
            <div className="seg">
              {[2, 3, 4, 6].map((b) => <button key={b} className={p.beats === b ? 'active' : ''} onClick={() => set({ beats: b })}>{b}</button>)}
            </div>
          </div>
        </section>

        <section className="band-card">
          <div className="band-head">
            <h2>Click</h2>
            <Toggle on={p.click.on} set={(v) => set({ click: { ...p.click, on: v } })} />
          </div>
          <Slider label="Volume" v={p.click.volume} set={(v) => set({ click: { ...p.click, volume: v } })} />
          <label className="check small"><input type="checkbox" checked={p.click.accent} onChange={(e) => set({ click: { ...p.click, accent: e.target.checked } })} /> Accent beat one</label>
          <p className="muted small">Send this to the band's in-ear mix, not the main speakers.</p>
        </section>

        <section className="band-card">
          <div className="band-head">
            <h2>Pads</h2>
            <Toggle on={p.pad.on} set={(v) => set({ pad: { ...p.pad, on: v } })} />
          </div>
          <div className="band-keys">
            {KEYS.map((k) => <button key={k} className={p.pad.key === k ? 'active' : ''} onClick={() => set({ followSong: false, pad: { ...p.pad, key: k } })}>{k}</button>)}
          </div>
          <div className="band-row">
            <div className="seg">
              <button className={!p.pad.minor ? 'active' : ''} onClick={() => set({ followSong: false, pad: { ...p.pad, minor: false } })}>Major</button>
              <button className={p.pad.minor ? 'active' : ''} onClick={() => set({ followSong: false, pad: { ...p.pad, minor: true } })}>Minor</button>
            </div>
            <label className="check small"><input type="checkbox" checked={p.followSong} onChange={(e) => set({ followSong: e.target.checked })} /> Follow song key</label>
          </div>
          <Slider label="Volume" v={p.pad.volume} set={(v) => set({ pad: { ...p.pad, volume: v } })} />
          <Slider label="Warmth" v={p.pad.warmth} set={(v) => set({ pad: { ...p.pad, warmth: v } })} />
        </section>

        <section className="band-card">
          <div className="band-head">
            <h2>Loops</h2>
            <Toggle on={p.loop.on} set={(v) => set({ loop: { ...p.loop, on: v } })} />
          </div>
          <div className="band-styles">
            {LOOP_STYLES.map((s) => (
              <button key={s.id} className={p.loop.style === s.id ? 'active' : ''} onClick={() => set({ loop: { ...p.loop, style: s.id as LoopStyle } })}>{s.name}</button>
            ))}
          </div>
          <Slider label="Volume" v={p.loop.volume} set={(v) => set({ loop: { ...p.loop, volume: v } })} />
          <div className="band-row">
            <button className="btn sm" onClick={() => engine.current?.restartBar()} disabled={!on}>Back to beat one</button>
            <span className="muted small">{style.perBeat === 3 ? 'Triplet feel' : 'Straight feel'} · follows the tempo</span>
          </div>
        </section>

        <MultitrackCard on={on} master={p.master} bandBpm={p.bpm} setBandBpm={bpm} />

        <section className="band-card">
          <div className="band-head"><h2>Output</h2></div>
          <Slider label="Master volume" v={p.master} set={(v) => set({ master: v })} />
          <p className="muted small">Tip: choose which speakers or interface this window plays through in Windows sound settings (App volume and device preferences), or on a Mac in System Settings → Sound. Keyboard: T taps tempo, arrow keys nudge it.</p>
        </section>
      </main>
    </div>
  );
}

function Toggle({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <button className={`band-toggle ${on ? 'on' : ''}`} onClick={() => set(!on)} aria-pressed={on}>
      <span />
    </button>
  );
}

function Slider({ label, v, set }: { label: string; v: number; set: (v: number) => void }) {
  return (
    <label className="band-slider">
      <span>{label}</span>
      <input type="range" min={0} max={1} step={0.01} value={v} onChange={(e) => set(Number(e.target.value))} />
      <span className="num">{Math.round(v * 100)}</span>
    </label>
  );
}
