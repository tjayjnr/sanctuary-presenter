// Band window: split a song into stems with AI, then play them as multitracks.
import { useEffect, useRef, useState } from 'react';
import { KEYS } from './engine';
import { MultitrackPlayer } from './multitrack';
import { STEM_LABELS, STEM_NAMES, deleteMultitrack, listMultitracks, modelCached, removeModel, splitSong, stemUrls, updateMultitrack, type Multitrack, type SplitEvent } from './stems';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function MultitrackCard({ on, master, bandBpm, setBandBpm }: { on: boolean; master: number; bandBpm: number; setBandBpm: (b: number) => void }) {
  const [list, setList] = useState<Multitrack[]>(listMultitracks);
  const [sel, setSel] = useState<string | null>(list[0]?.id ?? null);
  const [cached, setCached] = useState<boolean | null>(null);
  const [job, setJob] = useState<{ name: string; ev: SplitEvent; note?: string } | null>(null);
  const [err, setErr] = useState('');
  const [player, setPlayer] = useState<MultitrackPlayer | null>(null);
  const [time, setTime] = useState({ t: 0, d: 0, playing: false });
  const [, force] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const cancel = useRef<{ cancelled: boolean; worker?: Worker }>({ cancelled: false });
  const mt = list.find((m) => m.id === sel) ?? null;

  useEffect(() => void modelCached().then(setCached), [job]);

  // Load the chosen multitrack (only while Sound is on: nothing plays by itself).
  useEffect(() => {
    if (!mt || !on) return;
    let p: MultitrackPlayer | null = null;
    let alive = true;
    setErr('');
    stemUrls(mt)
      .then((u) => MultitrackPlayer.create(u, master))
      .then((x) => {
        if (!alive) return x.close();
        p = x;
        x.onTime = (t, d, playing) => setTime({ t, d, playing });
        setPlayer(x);
      })
      .catch((e) => setErr(`Could not open the stems: ${(e as Error).message}`));
    return () => {
      alive = false;
      p?.close();
      setPlayer(null);
      setTime({ t: 0, d: 0, playing: false });
    };
  }, [mt?.id, on]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => player?.setMaster(master), [player, master]);

  const split = async (f: File) => {
    const name = f.name.replace(/\.[^.]+$/, '');
    setErr('');
    cancel.current = { cancelled: false };
    setJob({ name, ev: { stage: 'decode' } });
    try {
      const m = await splitSong(f, name, (ev) => setJob((j) => ({ name, ev, note: ev.stage === 'split' && ev.note ? ev.note : j?.note })), cancel.current);
      setList(listMultitracks());
      setSel(m.id);
    } catch (e) {
      if (!cancel.current.cancelled) setErr((e as Error).message);
    } finally {
      setJob(null);
    }
  };

  const mixChange = () => {
    player?.applyMix();
    force((x) => x + 1);
  };
  const pct = job ? (job.ev.stage === 'download' ? job.ev.done / job.ev.total : job.ev.stage === 'split' ? job.ev.value : job.ev.stage === 'save' ? 1 : 0) : 0;
  const stageText = !job ? '' : job.ev.stage === 'download' ? `Downloading the AI model (once only): ${Math.round(job.ev.done / 1e6)} of ${Math.round(job.ev.total / 1e6)} MB` : job.ev.stage === 'decode' ? 'Reading the song…' : job.ev.stage === 'split' ? `Splitting into stems: ${Math.round(job.ev.value * 100)}%` : 'Saving the stems…';

  return (
    <section className="band-card band-wide">
      <div className="band-head">
        <h2>AI stems (multitracks)</h2>
        <div className="band-row">
          <button className="btn sm btn-primary" disabled={!!job} onClick={() => fileRef.current?.click()}>Split a song…</button>
          <input ref={fileRef} type="file" accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void split(f);
          }} />
        </div>
      </div>
      <p className="muted small">
        Pick a song file your church owns (MP3, WAV, M4A…). AI splits it into vocals, drums, bass and keys/other on this computer, so the band can practise or play along without any part. Songs from Spotify or Apple Music can't be split.
        {cached === false && ' The first split downloads the AI model (about 170 MB) and keeps it for next time.'}
      </p>
      {job && (
        <div className="stem-job">
          <div className="band-row"><b>{job.name}</b><span className="muted small">{stageText}</span><div className="grow" /><button className="btn sm" onClick={() => (cancel.current.cancelled = true, cancel.current.worker?.terminate(), setJob(null))}>Cancel</button></div>
          <div className="stem-bar"><span style={{ width: `${Math.round(pct * 100)}%` }} /></div>
          {job.note && <p className="muted small">{job.note}. A 4-minute song usually takes 1–3 minutes on a graphics card, longer without one.</p>}
        </div>
      )}
      {err && <p className="err small">{err}</p>}
      {list.length > 0 && (
        <div className="stem-layout">
          <div className="stem-list">
            {list.map((m) => (
              <button key={m.id} className={m.id === sel ? 'active' : ''} onClick={() => setSel(m.id)}>
                <b>{m.name}</b>
                <span className="muted small">{fmt(m.seconds)}{m.bpm ? ` · ${m.bpm} BPM` : ''}{m.key ? ` · ${m.key}` : ''}</span>
              </button>
            ))}
          </div>
          {mt && (
            <div className="stem-player">
              {!on && <p className="band-note" style={{ margin: 0 }}>Turn Sound on (top right) to play stems.</p>}
              <div className="band-row">
                <button className="band-round" disabled={!player} onClick={() => (player?.playing ? player.pause() : void player?.play())} aria-label={time.playing ? 'Pause' : 'Play'}>{time.playing ? '❚❚' : '▶'}</button>
                <button className="btn sm" disabled={!player} onClick={() => (player?.pause(), player?.seek(0))}>Stop</button>
                <input className="grow" type="range" min={0} max={time.d || mt.seconds} step={0.1} value={time.t} disabled={!player} onChange={(e) => player?.seek(Number(e.target.value))} aria-label="Position" />
                <span className="muted small">{fmt(time.t)} / {fmt(time.d || mt.seconds)}</span>
              </div>
              <div className="stem-mixer">
                {STEM_NAMES.map((s) => {
                  const m = player?.mix[s];
                  return (
                    <div key={s} className="stem-strip">
                      <b>{STEM_LABELS[s]}</b>
                      <input type="range" min={0} max={1} step={0.01} value={m?.volume ?? 0.9} disabled={!player} onChange={(e) => player && ((player.mix[s].volume = Number(e.target.value)), mixChange())} aria-label={`${STEM_LABELS[s]} volume`} />
                      <div className="band-row">
                        <button className={`btn sm ${m?.mute ? 'btn-live' : ''}`} disabled={!player} onClick={() => player && ((player.mix[s].mute = !player.mix[s].mute), mixChange())}>Mute</button>
                        <button className={`btn sm ${m?.solo ? 'btn-primary' : ''}`} disabled={!player} onClick={() => player && ((player.mix[s].solo = !player.mix[s].solo), mixChange())}>Solo</button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="band-row">
                <span className="muted small">Tempo</span>
                <input className="grow" style={{ minWidth: 160, width: "auto" }} type="range" min={0.7} max={1.3} step={0.01} value={player?.rate ?? 1} disabled={!player} onChange={(e) => (player?.setRate(Number(e.target.value)), force((x) => x + 1))} aria-label="Tempo" />
                <span className="small">{Math.round((player?.rate ?? 1) * 100)}%{mt.bpm ? ` · ${Math.round(mt.bpm * (player?.rate ?? 1))} BPM` : ''}</span>
                {mt.bpm && <button className="btn sm" disabled={!player} onClick={() => (player?.setRate(bandBpm / mt.bpm!), force((x) => x + 1))} title="Play the stems at the toolkit's tempo">Match {bandBpm} BPM</button>}
                {mt.bpm && <button className="btn sm" onClick={() => setBandBpm(Math.round(mt.bpm! * (player?.rate ?? 1)))} title="Set the click and loops to this song's tempo">Click follows song</button>}
              </div>
              <div className="band-row">
                <span className="muted small">Key</span>
                <button className="btn sm" disabled={!player?.canChangeKey} onClick={() => (player?.setKey(player.semitones - 1), force((x) => x + 1))}>♭ Down</button>
                <span className="small">{player?.semitones ? `${player.semitones > 0 ? '+' : ''}${player.semitones} semitone${Math.abs(player.semitones) === 1 ? '' : 's'}` : 'Original key'}{mt.key && player?.semitones ? ` (${transpose(mt.key, player.semitones)})` : ''}</span>
                <button className="btn sm" disabled={!player?.canChangeKey} onClick={() => (player?.setKey(player.semitones + 1), force((x) => x + 1))}>♯ Up</button>
                <select style={{ width: "auto", maxWidth: 140 }} value={mt.key ?? ''} onChange={(e) => (updateMultitrack(mt.id, { key: e.target.value || undefined }), setList(listMultitracks()))} aria-label="Original key">
                  <option value="">Original key?</option>
                  {KEYS.map((k) => <option key={k}>{k}</option>)}
                </select>
                <div className="grow" />
                <button className="btn sm danger" onClick={async () => {
                  if (!window.confirm(`Delete the stems for "${mt.name}"?`)) return;
                  await deleteMultitrack(mt);
                  const l = listMultitracks();
                  setList(l);
                  setSel(l[0]?.id ?? null);
                }}>Delete</button>
              </div>
            </div>
          )}
        </div>
      )}
      {cached && <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={async () => (await removeModel(), setCached(false))} title="Frees about 170 MB; it downloads again next time">Remove the AI model from this computer</button>}
    </section>
  );
}

function transpose(key: string, semi: number) {
  const i = KEYS.indexOf(key);
  return i < 0 ? key : KEYS[(((i + semi) % 12) + 12) % 12];
}
