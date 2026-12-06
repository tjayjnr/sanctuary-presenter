// Stage lighting: connect to a DMX node or lighting program, list fixtures, make scenes,
// and let the lights follow the service.
import { useEffect, useRef, useState } from 'react';
import type { Fixture, LightLevel, LightScene, Lighting } from '../types';
import { getLib, update, useLib } from '../lib/store';
import { FIXTURE_KINDS, defaultLighting, overlaps, sceneForItem, sceneFrame } from '../lib/lighting';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icon';
import { uid } from '../lib/util';
import type { Deck } from './ControlApp';

const setL = (fn: (l: Lighting) => void) => update((d) => fn((d.lighting ??= defaultLighting())));

/** Send a scene to the lights. */
export function goScene(id: string, fadeSec?: number) {
  const l = getLib().lighting;
  const sc = l?.scenes.find((s) => s.id === id);
  if (!l?.on || !sc || !window.spDmx) return;
  void window.spDmx.frame(sceneFrame(sc, l.fixtures, l.master), (fadeSec ?? l.fade) * 1000);
  if (l.current !== id) setL((x) => void (x.current = id));
}

/** Keeps the lighting connection in step with the settings, and follows the live item. */
export function useLightingBridge(live: Deck | null) {
  const lib = useLib();
  const l = lib.lighting;
  const cfgKey = l ? JSON.stringify([l.on, l.protocol, l.host, l.universe]) : '';
  useEffect(() => {
    if (!window.spDmx || !l) return;
    void window.spDmx.config({ on: l.on, protocol: l.protocol, host: l.host, universe: l.universe });
    if (l.on && l.current) goScene(l.current, 0);
  }, [cfgKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const itemId = live?.item.id;
  useEffect(() => {
    if (!live || !l?.on) return;
    const sc = sceneForItem(live.item, l);
    if (sc && sc !== l.current) goScene(sc);
  }, [itemId]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function LightingDialog({ onClose }: { onClose: () => void }) {
  const lib = useLib();
  const l = lib.lighting ?? defaultLighting();
  const [tab, setTab] = useState<'scenes' | 'fixtures' | 'setup'>('scenes');
  const [edit, setEdit] = useState<string | null>(null);
  const [st, setSt] = useState<{ on: boolean; sent: number; error: string } | null>(null);
  useEffect(() => {
    if (!lib.lighting) update((d) => void (d.lighting = defaultLighting()));
  }, [lib.lighting]);
  useEffect(() => {
    if (!window.spDmx) return;
    const id = setInterval(() => void window.spDmx!.status().then(setSt), 1000);
    return () => clearInterval(id);
  }, []);
  const bad = overlaps(l.fixtures);
  const scene = l.scenes.find((s) => s.id === edit);

  // Re-send while editing the current scene so changes show on stage straight away.
  const resend = useRef(0);
  useEffect(() => {
    if (!edit || edit !== l.current) return;
    clearTimeout(resend.current);
    resend.current = window.setTimeout(() => goScene(edit, 0.2), 60);
  }, [scene, edit, l.current]);

  return (
    <Modal title="Stage lighting" wide onClose={onClose}>
      {!window.spDmx && <p className="warn small">Lighting control works in the desktop app (it sends Art-Net or sACN on your network). Here you can set it up and try the scenes.</p>}
      <div className="dz-row">
        <label className="check big-toggle"><input type="checkbox" checked={l.on} onChange={(e) => setL((x) => void (x.on = e.target.checked))} /> <span>{l.on ? 'Lighting control is on' : 'Lighting control is off'}</span></label>
        <div className="grow" />
        {l.on && st && <span className={`small ${st.error ? 'warn' : 'muted'}`}>{st.error ? `Network: ${st.error}` : `Sending · ${st.sent} frames`}</span>}
      </div>
      <div className="seg" style={{ marginBottom: 12 }}>
        <button className={tab === 'scenes' ? 'active' : ''} onClick={() => setTab('scenes')}>Scenes</button>
        <button className={tab === 'fixtures' ? 'active' : ''} onClick={() => setTab('fixtures')}>Lights ({l.fixtures.length})</button>
        <button className={tab === 'setup' ? 'active' : ''} onClick={() => setTab('setup')}>Connection</button>
      </div>

      {tab === 'scenes' && (
        <>
          <div className="light-scenes">
            {l.scenes.map((s) => (
              <div key={s.id} className={`light-scene ${l.current === s.id ? 'live' : ''}`}>
                <button className="light-go" onClick={() => goScene(s.id)} disabled={!l.on} style={{ background: swatch(s) }}>
                  <span>{s.name}</span>
                </button>
                <button className="icon-btn sm" title="Edit" onClick={() => setEdit(edit === s.id ? null : s.id)}><Icon name="edit" size={14} /></button>
              </div>
            ))}
            <button className="btn sm" onClick={() => {
              const id = uid('sc_');
              setL((x) => void x.scenes.push({ id, name: 'New scene', all: { intensity: 60, color: '#ffffff' }, levels: {} }));
              setEdit(id);
            }}><Icon name="plus" size={14} /> Scene</button>
          </div>
          {scene && <SceneEditor s={scene} fixtures={l.fixtures} onDelete={() => (setL((x) => void (x.scenes = x.scenes.filter((y) => y.id !== scene.id))), setEdit(null))} />}
          <div className="plan-card" style={{ marginTop: 12 }}>
            <label className="check"><input type="checkbox" checked={l.follow} onChange={(e) => setL((x) => void (x.follow = e.target.checked))} /> <span>Change the lights as the service moves on</span></label>
            <div className="dz-row" style={{ marginTop: 8 }}>
              {([['songScene', 'Songs'], ['scriptureScene', 'Scripture'], ['mediaScene', 'Videos and pictures']] as const).map(([k, label]) => (
                <label key={k} className="field"><span>{label}</span>
                  <select value={l[k]} disabled={!l.follow} onChange={(e) => setL((x) => void (x[k] = e.target.value))}>
                    <option value="">Leave as is</option>
                    {l.scenes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
              ))}
              <label className="field"><span>Fade (seconds)</span><input type="number" min={0} max={30} step={0.5} value={l.fade} onChange={(e) => setL((x) => void (x.fade = Number(e.target.value)))} /></label>
              <label className="field"><span>Master {l.master}%</span><input type="range" min={0} max={100} value={l.master} onChange={(e) => setL((x) => void (x.master = Number(e.target.value)))} onPointerUp={() => l.current && goScene(l.current, 0.3)} /></label>
            </div>
            <p className="muted small">Any item can also pick its own scene in its edit window (Lights when this goes live).</p>
          </div>
        </>
      )}

      {tab === 'fixtures' && (
        <>
          <table className="usage-table">
            <thead><tr><th>Name</th><th>Type</th><th>Start address</th><th /></tr></thead>
            <tbody>
              {l.fixtures.map((f) => (
                <tr key={f.id} className={bad.includes(f.id) ? 'bad-row' : ''}>
                  <td><input value={f.name} onChange={(e) => setF(f.id, { name: e.target.value })} /></td>
                  <td>
                    <select value={f.kind} onChange={(e) => setF(f.id, { kind: e.target.value as Fixture['kind'] })}>
                      {FIXTURE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
                    </select>
                  </td>
                  <td><input type="number" min={1} max={512} value={f.address} onChange={(e) => setF(f.id, { address: Math.max(1, Math.min(512, Number(e.target.value))) })} /></td>
                  <td><button className="icon-btn sm" title="Remove" onClick={() => setL((x) => void (x.fixtures = x.fixtures.filter((y) => y.id !== f.id)))}><Icon name="trash" size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {bad.length > 0 && <p className="warn small">Some lights share DMX channels (marked). Check their start addresses.</p>}
          <button className="btn sm" style={{ marginTop: 8 }} onClick={() => {
            const next = l.fixtures.reduce((m, f) => Math.max(m, f.address + (FIXTURE_KINDS.find((k) => k.id === f.kind)?.channels ?? 1)), 1);
            setL((x) => void x.fixtures.push({ id: uid('fx_'), name: `Light ${x.fixtures.length + 1}`, address: next, kind: 'drgb' }));
          }}><Icon name="plus" size={14} /> Add light</button>
          <p className="muted small">Set the start address shown on each light (its DMX address), and the channel layout from its manual.</p>
        </>
      )}

      {tab === 'setup' && (
        <>
          <div className="dz-row">
            <label className="field"><span>Protocol</span>
              <select value={l.protocol} onChange={(e) => setL((x) => void (x.protocol = e.target.value as Lighting['protocol']))}>
                <option value="artnet">Art-Net</option>
                <option value="sacn">sACN (E1.31)</option>
              </select>
            </label>
            <label className="field"><span>Send to (IP address)</span><input value={l.host} placeholder={l.protocol === 'sacn' ? 'Leave empty for multicast' : '255.255.255.255 for everyone'} onChange={(e) => setL((x) => void (x.host = e.target.value))} /></label>
            <label className="field"><span>Universe</span><input type="number" min={0} value={l.universe} onChange={(e) => setL((x) => void (x.universe = Number(e.target.value)))} /></label>
          </div>
          <ul className="small setup-steps">
            <li><b>DMX network box</b> (Enttec ODE, DMXking, Chauvet Net-X…): plug it into the same network as this computer, use Art-Net, and type its IP address.</li>
            <li><b>USB DMX cable</b> (Enttec Open DMX / DMX USB Pro and similar): install the free program QLC+, set its USB output, and set its input to Art-Net. Then send to 127.0.0.1 here.</li>
            <li><b>Lighting desk or software</b> that listens to Art-Net or sACN: send to its IP and pick the universe it listens on.</li>
          </ul>
        </>
      )}
    </Modal>
  );
}

const setF = (id: string, p: Partial<Fixture>) => setL((x) => {
  const f = x.fixtures.find((y) => y.id === id);
  if (f) Object.assign(f, p);
});

function swatch(s: LightScene) {
  const c = s.all.color;
  const a = Math.max(0.12, s.all.intensity / 100);
  return `linear-gradient(135deg, color-mix(in srgb, ${c} ${Math.round(a * 100)}%, #111), #111)`;
}

function SceneEditor({ s, fixtures, onDelete }: { s: LightScene; fixtures: Fixture[]; onDelete: () => void }) {
  const set = (fn: (x: LightScene) => void) => setL((l) => {
    const sc = l.scenes.find((y) => y.id === s.id);
    if (sc) fn(sc);
  });
  return (
    <div className="plan-card" style={{ marginTop: 10 }}>
      <div className="dz-row">
        <label className="field"><span>Scene name</span><input value={s.name} onChange={(e) => set((x) => void (x.name = e.target.value))} /></label>
        <div className="grow" />
        <button className="btn sm danger" onClick={onDelete}><Icon name="trash" size={14} /> Delete scene</button>
      </div>
      <LevelRow label="All lights" v={s.all} onChange={(v) => set((x) => void (x.all = v))} />
      {fixtures.map((f) => (
        <LevelRow key={f.id} label={f.name} v={s.levels[f.id] ?? s.all} onChange={(v) => set((x) => void (x.levels[f.id] = v))} onClear={s.levels[f.id] ? () => set((x) => void delete x.levels[f.id]) : undefined} />
      ))}
    </div>
  );
}

function LevelRow({ label, v, onChange, onClear }: { label: string; v: LightLevel; onChange: (v: LightLevel) => void; onClear?: () => void }) {
  return (
    <div className="light-level">
      <span className="lbl">{label}</span>
      <input type="range" min={0} max={100} value={v.intensity} onChange={(e) => onChange({ ...v, intensity: Number(e.target.value) })} />
      <span className="num">{v.intensity}%</span>
      <input type="color" value={v.color} onChange={(e) => onChange({ ...v, color: e.target.value })} />
      {onClear && <button className="btn sm" onClick={onClear}>Same as all</button>}
    </div>
  );
}
