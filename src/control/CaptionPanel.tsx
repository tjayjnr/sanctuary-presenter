// Live captions: listen to the preacher, put the words on screen, and translate them if wanted.
import { useEffect, useRef, useState } from 'react';
import type { Captions } from '../types';
import { listenSupported, startListening, type Listener } from '../lib/listen';
import { CAPTION_LANGS, SPOKEN_LANGS, captionTail, setCaptions, useCaptions } from '../lib/captions';
import { activeProvider, modelFor, runText, useKeyStatus } from '../ai/client';
import { Icon } from '../components/Icon';

const KEEP = 12;
const PREFS = 'sanctuary-captions';

type Prefs = Omit<Captions, 'original' | 'translated'> & { translate: boolean; spoken: string };
const defaults: Prefs = { lang: 'French', show: 'original', audience: true, stage: true, stream: true, position: 'bottom', size: 46, translate: false, spoken: 'en-US' };

function loadPrefs(): Prefs {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(PREFS) || '{}') };
  } catch {
    return defaults;
  }
}

export function CaptionPanel() {
  const [p, setP] = useState<Prefs>(loadPrefs);
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const cap = useCaptions();
  const keys = useKeyStatus();
  const provider = activeProvider(keys);
  const listener = useRef<Listener | null>(null);
  const lines = useRef<{ original: string[]; translated: string[] }>({ original: [], translated: [] });
  const queue = useRef(Promise.resolve());
  const pref = useRef(p);
  pref.current = p;

  const publish = () => {
    const x = pref.current;
    setCaptions({ original: lines.current.original, translated: lines.current.translated, lang: x.lang, show: x.translate ? x.show : 'original', audience: x.audience, stage: x.stage, stream: x.stream, position: x.position, size: x.size });
  };
  useEffect(() => {
    localStorage.setItem(PREFS, JSON.stringify(p));
    if (on) publish();
  }, [p]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (text: string) => {
    const t = text.trim();
    if (!t) return;
    lines.current.original = [...lines.current.original, t].slice(-KEEP);
    publish();
    const x = pref.current;
    if (!x.translate || !provider) return;
    queue.current = queue.current.then(async () => {
      try {
        const out = await runText({
          provider,
          model: modelFor(provider),
          effort: 'low',
          system: `You translate live church sermon captions into ${x.lang}. Keep Bible names and references accurate. Reply with the translation only, no notes.`,
          prompt: `Earlier: ${captionTail(lines.current.original.slice(0, -1), 300)}\n\nTranslate this new part: ${t}`,
        });
        lines.current.translated = [...lines.current.translated, out.trim()].slice(-KEEP);
        publish();
      } catch (e) {
        setErr(`Translation: ${(e as Error).message}`);
      }
    });
  };

  const start = async () => {
    setErr('');
    const sup = await listenSupported();
    if (!sup) return setErr(window.spSpeech ? 'Captions use your OpenAI key for listening. Open Assistant and add an OpenAI key.' : 'Use Chrome or Edge for captions in the web version, or the desktop app.');
    try {
      listener.current = await startListening({ lang: p.spoken, onText: add, onInterim: setInterim, onError: setErr, onLevel: setLevel });
      lines.current = { original: [], translated: [] };
      setOn(true);
      publish();
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    }
  };
  const stop = () => {
    listener.current?.stop();
    listener.current = null;
    setOn(false);
    setInterim('');
    setCaptions(null);
  };
  useEffect(() => () => listener.current?.stop(), []);

  const set = (x: Partial<Prefs>) => setP((o) => ({ ...o, ...x }));
  return (
    <div className="alert-panel caption-panel">
      <div className="timer-head">
        <Icon name="mic" />
        <span>Live captions</span>
        <span className="grow" />
        {on && <span className="pill live">ON AIR</span>}
      </div>
      <div className="timer-row">
        <select value={p.spoken} onChange={(e) => set({ spoken: e.target.value })} disabled={on} title="Language being spoken">
          {SPOKEN_LANGS.map((l) => <option key={l.code} value={l.code}>Spoken: {l.name}</option>)}
        </select>
        {on ? <button className="btn sm btn-live" onClick={stop}>Stop</button> : <button className="btn sm btn-primary" onClick={start}><Icon name="mic" size={14} /> Start</button>}
      </div>
      {on && <div className="mic-level"><span style={{ width: `${Math.min(100, level * 180)}%` }} /></div>}
      <label className="check small">
        <input type="checkbox" checked={p.translate} onChange={(e) => set({ translate: e.target.checked })} />
        <span>Translate to</span>
        <select value={p.lang} onChange={(e) => set({ lang: e.target.value })} disabled={!p.translate}>
          {CAPTION_LANGS.map((l) => <option key={l}>{l}</option>)}
        </select>
      </label>
      {p.translate && !provider && <p className="muted small">Translation uses your Claude or ChatGPT key. Add one in Assistant settings.</p>}
      {p.translate && (
        <div className="seg">
          {(['original', 'translation', 'both'] as const).map((s) => <button key={s} className={p.show === s ? 'active' : ''} onClick={() => set({ show: s })}>{s === 'original' ? 'Spoken' : s === 'translation' ? 'Translated' : 'Both'}</button>)}
        </div>
      )}
      <div className="checks">
        <label className="check small"><input type="checkbox" checked={p.audience} onChange={(e) => set({ audience: e.target.checked })} /> Audience</label>
        <label className="check small"><input type="checkbox" checked={p.stage} onChange={(e) => set({ stage: e.target.checked })} /> Stage</label>
        <label className="check small"><input type="checkbox" checked={p.stream} onChange={(e) => set({ stream: e.target.checked })} /> Livestream</label>
      </div>
      <div className="timer-row">
        <select value={p.position} onChange={(e) => set({ position: e.target.value as Prefs['position'] })}>
          <option value="bottom">At the bottom</option>
          <option value="top">At the top</option>
        </select>
        <select value={p.size} onChange={(e) => set({ size: Number(e.target.value) })}>
          {[34, 40, 46, 54, 64].map((s) => <option key={s} value={s}>Size {s}</option>)}
        </select>
      </div>
      {on && (
        <div className="caption-preview">
          {captionTail(cap?.original ?? [], 200) || <span className="muted">Listening…</span>} <span className="muted">{interim}</span>
          {p.translate && cap?.translated.length ? <div className="caption-tr">{captionTail(cap.translated, 200)}</div> : null}
        </div>
      )}
      {err && <p className="err small">{err}</p>}
    </div>
  );
}
