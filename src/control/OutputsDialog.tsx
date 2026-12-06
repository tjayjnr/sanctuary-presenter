import { useCallback, useEffect, useRef, useState } from 'react';
import type { OutputConfig, ScreenInfo } from '../types';
import { getLib, update, useLib } from '../lib/store';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import { uid } from '../lib/util';

const popups = new Map<string, Window>();

export function useOutputs() {
  const [screens, setScreens] = useState<ScreenInfo[]>([]);
  const [open, setOpen] = useState<string[]>([]);
  const started = useRef(false);

  const openOutput = useCallback(async (o: OutputConfig) => {
    if (window.sp) {
      const res = await window.sp.openOutput({ id: o.id, kind: o.kind, displayId: o.displayId, name: o.name });
      if (!res.fullscreen) toast(`${o.name} opened in a window. Pick a projector or TV screen to make it full screen.`);
    } else {
      const w = window.open(`${location.pathname}#/${o.kind === 'stage' ? 'stage' : 'output'}?id=${o.id}`, o.id, 'width=960,height=540');
      if (!w) return toast('Allow pop-ups to open output windows', 'error');
      popups.set(o.id, w);
      const iv = setInterval(() => {
        if (w.closed) {
          clearInterval(iv);
          popups.delete(o.id);
          setOpen((x) => x.filter((y) => y !== o.id));
        }
      }, 1000);
    }
    setOpen((x) => [...new Set([...x, o.id])]);
  }, []);

  const closeOutput = useCallback(async (id: string) => {
    if (window.sp) await window.sp.closeOutput(id);
    else popups.get(id)?.close();
    setOpen((x) => x.filter((y) => y !== id));
  }, []);

  useEffect(() => {
    if (!window.sp) return;
    window.sp.listScreens().then(setScreens);
    window.sp.listOpenOutputs().then(setOpen);
    const off1 = window.sp.onScreensChanged(setScreens);
    const off2 = window.sp.onOutputClosed((id) => setOpen((x) => x.filter((y) => y !== id)));
    return () => {
      off1();
      off2();
    };
  }, []);

  // On start-up, reopen outputs that were switched on last time, if their screen is still connected.
  useEffect(() => {
    if (started.current || !window.sp || !screens.length) return;
    started.current = true;
    for (const o of getLib().settings.outputs) {
      if (o.enabled && screens.some((s) => s.id === o.displayId && !s.isControl)) openOutput(o);
    }
  }, [screens, openOutput]);

  return { screens, open, openOutput, closeOutput };
}

/** Turns an output on (picking a projector screen if none is chosen yet) or off. */
export async function toggleOutput(o: OutputConfig, outputs: ReturnType<typeof useOutputs>) {
  const setOut = (p: Partial<OutputConfig>) =>
    update((d) => {
      const x = d.settings.outputs.find((y) => y.id === o.id);
      if (x) Object.assign(x, p);
    });
  if (outputs.open.includes(o.id)) {
    await outputs.closeOutput(o.id);
    setOut({ enabled: false });
    return;
  }
  let displayId = o.displayId;
  if (!displayId && outputs.screens.length) {
    displayId = (outputs.screens.find((s) => !s.isControl) ?? outputs.screens[0]).id;
    setOut({ displayId });
  }
  await outputs.openOutput({ ...o, displayId });
  setOut({ enabled: true });
}

export function OutputsDialog({ outputs, onClose }: { outputs: ReturnType<typeof useOutputs>; onClose: () => void }) {
  const lib = useLib();
  const { screens, open } = outputs;
  const setOut = (id: string, p: Partial<OutputConfig>) =>
    update((d) => {
      const o = d.settings.outputs.find((x) => x.id === id);
      if (o) Object.assign(o, p);
    });

  const toggle = (o: OutputConfig) => toggleOutput(o, outputs);

  return (
    <Modal title="Screens & outputs" wide onClose={onClose}>
      <div className="outputs">
        <div className="screens-map">
          <div className="muted small">Connected screens</div>
          <div className="screens-row">
            {window.sp ? (
              screens.map((s) => (
                <div key={s.id} className={`screen-box ${s.isControl ? 'control' : ''}`} style={{ aspectRatio: `${s.width}/${s.height}` }}>
                  <div className="screen-num">{s.index}</div>
                  <div className="small">{s.label}</div>
                  <div className="muted xsmall">
                    {s.width}×{s.height}
                    {s.isControl ? ' · this screen' : ''}
                  </div>
                  <div className="screen-outs">
                    {lib.settings.outputs
                      .filter((o) => o.displayId === s.id && open.includes(o.id))
                      .map((o) => (
                        <span key={o.id} className={`pill ${o.kind === 'stage' ? 'gold' : 'live'}`}>
                          {o.name}
                        </span>
                      ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="hint-line">Browser preview mode: outputs open as pop-up windows. In the desktop app you choose a projector or TV here.</div>
            )}
          </div>
        </div>

        <table className="out-table">
          <thead>
            <tr>
              <th>Output</th>
              <th>Shows</th>
              <th>Screen</th>
              <th>Options</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lib.settings.outputs.map((o) => {
              const isOpen = open.includes(o.id);
              return (
                <tr key={o.id}>
                  <td>
                    <input value={o.name} onChange={(e) => setOut(o.id, { name: e.target.value })} />
                  </td>
                  <td>
                    <select value={o.kind} onChange={(e) => setOut(o.id, { kind: e.target.value as OutputConfig['kind'] })} disabled={isOpen}>
                      <option value="audience">Audience (slides)</option>
                      <option value="stage">Stage display</option>
                    </select>
                  </td>
                  <td>
                    {window.sp ? (
                      <select value={o.displayId} onChange={(e) => setOut(o.id, { displayId: e.target.value })} disabled={isOpen}>
                        <option value="">Choose a screen…</option>
                        {screens.map((s) => (
                          <option key={s.id} value={s.id}>
                            Screen {s.index}: {s.label} {s.isControl ? '(this screen, opens as a window)' : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="muted small">Pop-up window</span>
                    )}
                  </td>
                  <td>
                    {o.kind === 'audience' && (
                      <div className="checks">
                        <label className="toggle small" title="Video sound plays from this output">
                          <input type="checkbox" checked={o.audio} onChange={(e) => setOut(o.id, { audio: e.target.checked })} /> <span>Sound</span>
                        </label>
                        <label className="toggle small" title="Lower-third text on green, for livestream keying">
                          <input type="checkbox" checked={o.lowerThird} onChange={(e) => setOut(o.id, { lowerThird: e.target.checked })} /> <span>Livestream lower third</span>
                        </label>
                      </div>
                    )}
                  </td>
                  <td className="nowrap">
                    <button className={`btn sm ${isOpen ? 'btn-live' : 'btn-primary'}`} onClick={() => toggle(o)}>
                      <Icon name="monitor" /> {isOpen ? 'On' : 'Off'}
                    </button>
                    <button
                      className="icon-btn sm danger"
                      title="Remove output"
                      disabled={isOpen}
                      onClick={() => update((d) => void (d.settings.outputs = d.settings.outputs.filter((x) => x.id !== o.id)))}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="row-gap">
          <button
            className="btn sm"
            onClick={() =>
              update((d) =>
                void d.settings.outputs.push({ id: uid('out_'), name: `Screen ${d.settings.outputs.length + 1}`, kind: 'audience', displayId: '', enabled: false, audio: false, lowerThird: false }),
              )
            }
          >
            <Icon name="plus" /> Add output
          </button>
          <span className="muted small">Send the same slides to several screens, or add a stage display for the worship team and preacher.</span>
        </div>
      </div>
    </Modal>
  );
}
