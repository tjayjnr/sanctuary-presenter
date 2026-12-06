// Full-screen editor for fliers and graphics: drag layers, edit text, colours and pictures,
// then save as a picture, put it on screen or download it for social media and print.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Design, DesignImage, DesignLayer, DesignShape, DesignText } from '../../types';
import { update, useLib } from '../../lib/store';
import { DESIGN_SIZES, clampBox, resizeDesign, shape, text } from '../../lib/designs';
import { FONTS } from '../../lib/themes';
import { DesignView, type MediaLookup } from '../../components/DesignView';
import { Icon } from '../../components/Icon';
import { toast } from '../../components/Toast';
import { putFile } from '../../lib/webmedia';
import { uid, MOD } from '../../lib/util';
import { useCtl } from '../ControlApp';
import { saveImageToMedia } from '../../ai/media';

export function useMediaLookup(): MediaLookup {
  const lib = useLib();
  const logo = lib.settings.branding?.logoMediaId;
  return useCallback((id: string) => lib.media.find((m) => m.id === (id === 'logo' ? logo : id))?.url, [lib.media, logo]);
}

/** Render a design to a PNG data URL at its real size. */
export async function designToPng(node: HTMLElement, d: Design): Promise<string> {
  const { toPng } = await import('html-to-image');
  await document.fonts?.ready;
  return toPng(node, { width: d.w, height: d.h, pixelRatio: 1, cacheBust: false, style: { transform: 'none', left: '0', top: '0' } });
}

type Drag = { id: string; mode: 'move' | 'resize'; sx: number; sy: number; box: { x: number; y: number; w: number; h: number } };

export function Designer({ id, onClose }: { id: string; onClose: () => void }) {
  const lib = useLib();
  const ctl = useCtl();
  const media = useMediaLookup();
  const saved = lib.designs?.find((d) => d.id === id);
  const [d, setD] = useState<Design | null>(() => (saved ? structuredClone(saved) : null));
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const history = useRef<Design[]>([]);
  const stageRef = useRef<HTMLDivElement>(null);
  const nodeRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [scale, setScale] = useState(0.4);
  const drag = useRef<Drag | null>(null);

  // Save to the library shortly after each change.
  useEffect(() => {
    if (!d) return;
    const t = setTimeout(() => update((lib2) => {
      const list = (lib2.designs ??= []);
      const i = list.findIndex((x) => x.id === d.id);
      const copy = { ...structuredClone(d), updated: Date.now() };
      if (i >= 0) list[i] = copy;
      else list.unshift(copy);
    }), 400);
    return () => clearTimeout(t);
  }, [d]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el || !d) return;
    const fitNow = () => setScale(Math.min((el.clientWidth - 48) / d.w, (el.clientHeight - 48) / d.h));
    fitNow();
    const ro = new ResizeObserver(fitNow);
    ro.observe(el);
    return () => ro.disconnect();
  }, [d?.w, d?.h, !!d]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = useCallback((fn: (x: Design) => void, record = true) => {
    setD((cur) => {
      if (!cur) return cur;
      if (record) history.current = [...history.current.slice(-49), cur];
      const next = structuredClone(cur);
      fn(next);
      return next;
    });
  }, []);
  const setLayer = (lid: string, p: Partial<DesignLayer>, record = true) => change((x) => {
    const i = x.layers.findIndex((l) => l.id === lid);
    if (i >= 0) x.layers[i] = { ...x.layers[i], ...p } as DesignLayer;
  }, record);
  const undo = () => {
    const prev = history.current.pop();
    if (prev) setD(prev);
  };
  const addLayer = (l: DesignLayer) => {
    change((x) => void x.layers.push(l));
    setSel(l.id);
  };
  const remove = (lid: string) => {
    change((x) => void (x.layers = x.layers.filter((l) => l.id !== lid)));
    setSel(null);
  };
  const duplicate = (lid: string) => {
    const l = d?.layers.find((x) => x.id === lid);
    if (l) addLayer({ ...structuredClone(l), id: uid('ly_'), x: l.x + 30, y: l.y + 30 });
  };
  const move = (lid: string, dir: 1 | -1) => change((x) => {
    const i = x.layers.findIndex((l) => l.id === lid);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= x.layers.length) return;
    [x.layers[i], x.layers[j]] = [x.layers[j], x.layers[i]];
  });

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') return e.preventDefault(), undo();
      if (e.key === 'Escape') return sel ? setSel(null) : onClose();
      if (!sel) return;
      if (e.key === 'Delete' || e.key === 'Backspace') return e.preventDefault(), remove(sel);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') return e.preventDefault(), duplicate(sel);
      const step = e.shiftKey ? 10 : 1;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      if (dx || dy) {
        e.preventDefault();
        const l = d?.layers.find((x) => x.id === sel);
        if (l) setLayer(sel, { x: l.x + dx, y: l.y + dy });
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  if (!d) return null;
  const layer = d.layers.find((l) => l.id === sel) ?? null;

  const startDrag = (e: React.PointerEvent, l: DesignLayer, mode: Drag['mode']) => {
    e.stopPropagation();
    setSel(l.id);
    if (l.locked) return;
    history.current = [...history.current.slice(-49), d];
    drag.current = { id: l.id, mode, sx: e.clientX, sy: e.clientY, box: { x: l.x, y: l.y, w: l.w, h: l.h } };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g) return;
    const dx = (e.clientX - g.sx) / scale;
    const dy = (e.clientY - g.sy) / scale;
    const b = g.mode === 'move' ? clampBox(g.box.x + dx, g.box.y + dy, g.box.w, g.box.h, d.w, d.h) : clampBox(g.box.x, g.box.y, g.box.w + dx, g.box.h + dy, d.w, d.h);
    setLayer(g.id, b, false);
  };
  const endDrag = () => void (drag.current = null);

  const addPicture = async (f: File) => {
    const mid = uid('med_');
    let url: string;
    if (window.spPresent) url = await window.spPresent.saveBytes(f.name, new Uint8Array(await f.arrayBuffer()));
    else {
      await putFile(mid, f);
      url = URL.createObjectURL(f);
    }
    update((x) => void x.media.push({ id: mid, name: f.name, kind: 'image', url }));
    return mid;
  };

  const render = async () => {
    setSel(null);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return designToPng(nodeRef.current!, d);
  };
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      console.error(err);
      toast(`Could not make the picture: ${(err as Error).message ?? err}`, 'error');
    } finally {
      setBusy('');
    }
  };
  const download = () => run('Exporting', async () => {
    const png = await render();
    const a = document.createElement('a');
    a.href = png;
    a.download = `${d.name.replace(/[^\w\- ]+/g, '').trim() || 'design'}.png`;
    a.click();
    toast('Picture downloaded');
  });
  const toMedia = (show: boolean) => run(show ? 'Putting on screen' : 'Saving', async () => {
    const png = await render();
    const mid = await saveImageToMedia(d.name, png);
    if (show) {
      const item = { id: uid('it_'), type: 'media' as const, mediaId: mid };
      ctl.addToService(item);
    } else toast('Saved to Media');
  });

  const pictures = lib.media.filter((m) => m.kind === 'image' && !m.deck);
  const sizeId = DESIGN_SIZES.find((s) => s.w === d.w && s.h === d.h)?.id ?? 'custom';

  return (
    <div className="designer" role="dialog" aria-label="Designer">
      <header className="designer-top">
        <Icon name="wand" />
        <input className="designer-name" value={d.name} onChange={(e) => change((x) => void (x.name = e.target.value), false)} aria-label="Design name" />
        <span className="muted">{d.w} × {d.h}</span>
        <div className="grow" />
        <button className="btn sm" onClick={undo} disabled={!history.current.length} title={`Undo (${MOD}Z)`}>Undo</button>
        <button className="btn sm" onClick={download} disabled={!!busy}><Icon name="download" size={14} /> Download PNG</button>
        <button className="btn sm" onClick={() => toMedia(false)} disabled={!!busy}><Icon name="image" size={14} /> Save to Media</button>
        <button className="btn sm btn-primary" onClick={() => toMedia(true)} disabled={!!busy}><Icon name="live" size={14} /> Add to service</button>
        <button className="icon-btn" onClick={onClose} aria-label="Close designer"><Icon name="x" /></button>
      </header>
      <div className="designer-body">
        <aside className="designer-side">
          <div className="dz-title">Add</div>
          <div className="dz-add">
            <button className="btn sm" onClick={() => addLayer(text({ text: 'New text', x: d.w * 0.1, y: d.h * 0.45, w: d.w * 0.8, h: d.h * 0.08, size: Math.round(d.w / 16) }))}><Icon name="text" size={14} /> Text</button>
            <button className="btn sm" onClick={() => addLayer(shape({ x: d.w * 0.3, y: d.h * 0.4, w: d.w * 0.4, h: d.h * 0.15, fill: '#f2c14e', radius: 12 }))}>▭ Box</button>
            <button className="btn sm" onClick={() => addLayer(shape({ shape: 'ellipse', x: d.w * 0.35, y: d.h * 0.35, w: d.w * 0.3, h: d.w * 0.3, fill: '#ffffff33' }))}>◯ Circle</button>
            <button className="btn sm" onClick={() => addLayer(shape({ shape: 'line', x: d.w * 0.3, y: d.h * 0.5, w: d.w * 0.4, h: 6, fill: '#ffffff', strokeWidth: 6 }))}>― Line</button>
            <button className="btn sm" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} /> Picture</button>
            <button className="btn sm" disabled={!lib.settings.branding?.logoMediaId} title={lib.settings.branding?.logoMediaId ? 'Church logo' : 'Set the church logo first (toolbar Logo button)'} onClick={() => addLayer({ id: uid('ly_'), kind: 'image', src: 'logo', fit: 'contain', x: d.w * 0.4, y: d.h * 0.04, w: d.w * 0.2, h: d.w * 0.12 })}><Icon name="badge" size={14} /> Logo</button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const mid = await addPicture(f);
            addLayer({ id: uid('ly_'), kind: 'image', src: mid, fit: 'cover', x: d.w * 0.2, y: d.h * 0.2, w: d.w * 0.6, h: d.h * 0.35 });
          }} />
          {pictures.length > 0 && (
            <>
              <div className="dz-title">Pictures in Media</div>
              <div className="dz-pics">
                {pictures.slice(0, 24).map((m) => (
                  <button key={m.id} title={`Add ${m.name}`} onClick={() => addLayer({ id: uid('ly_'), kind: 'image', src: m.id, fit: 'cover', x: d.w * 0.2, y: d.h * 0.2, w: d.w * 0.6, h: d.h * 0.35 })}>
                    <img src={m.url} alt="" />
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="dz-title">Layers <span className="muted">(top first)</span></div>
          <div className="dz-layers">
            {[...d.layers].reverse().map((l) => (
              <div key={l.id} className={`dz-layer ${sel === l.id ? 'active' : ''}`} onClick={() => setSel(l.id)}>
                <span className="dz-kind">{l.kind === 'text' ? 'T' : l.kind === 'image' ? '▣' : l.kind === 'shape' && l.shape === 'ellipse' ? '◯' : '▭'}</span>
                <span className="dz-label">{l.kind === 'text' ? l.text.split('\n')[0] || 'Text' : l.kind === 'image' ? (l.src === 'logo' ? 'Church logo' : 'Picture') : l.shape === 'line' ? 'Line' : l.shape === 'ellipse' ? 'Circle' : 'Box'}</span>
                <button className="icon-btn xs" title={l.hidden ? 'Show' : 'Hide'} onClick={(e) => (e.stopPropagation(), setLayer(l.id, { hidden: !l.hidden }))}>{l.hidden ? '◌' : <Icon name="eye" size={12} />}</button>
                <button className="icon-btn xs" title="Bring forward" onClick={(e) => (e.stopPropagation(), move(l.id, 1))}><Icon name="up" size={12} /></button>
                <button className="icon-btn xs" title="Send backward" onClick={(e) => (e.stopPropagation(), move(l.id, -1))}><Icon name="down" size={12} /></button>
              </div>
            ))}
          </div>
        </aside>
        <main className="designer-stage" ref={stageRef} onPointerDown={() => setSel(null)} onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
          {busy && <div className="designer-busy">{busy}…</div>}
          <div className="designer-canvas" style={{ boxShadow: '0 10px 40px rgba(0,0,0,.5)' }}>
            <DesignView d={d} media={media} scale={scale} ref={nodeRef} />
            <div className="dz-hits" style={{ width: d.w * scale, height: d.h * scale }}>
              {d.layers.map((l) => !l.hidden && (
                <div
                  key={l.id}
                  className={`dz-hit ${sel === l.id ? 'sel' : ''} ${l.locked ? 'locked' : ''}`}
                  style={{ left: l.x * scale, top: l.y * scale, width: l.w * scale, height: (l.kind === 'shape' && l.shape === 'line' ? Math.max(l.strokeWidth ?? l.h, 8) : l.h) * scale, transform: l.rotate ? `rotate(${l.rotate}deg)` : undefined }}
                  onPointerDown={(e) => startDrag(e, l, 'move')}
                  onDoubleClick={() => l.kind === 'text' && (document.getElementById('dz-text') as HTMLTextAreaElement | null)?.focus()}
                >
                  {sel === l.id && !l.locked && <span className="dz-handle" onPointerDown={(e) => startDrag(e, l, 'resize')} title="Drag to resize" />}
                </div>
              ))}
            </div>
          </div>
        </main>
        <aside className="designer-props">
          {layer ? <LayerProps l={layer} set={(p) => setLayer(layer.id, p)} pictures={pictures} onDelete={() => remove(layer.id)} onDuplicate={() => duplicate(layer.id)} W={d.w} H={d.h} /> : (
            <>
              <div className="dz-title">Design</div>
              <label className="field">
                <span>Size</span>
                <select value={sizeId} onChange={(e) => {
                  const s = DESIGN_SIZES.find((x) => x.id === e.target.value);
                  if (s) change((x) => Object.assign(x, resizeDesign(x, s.w, s.h)));
                }}>
                  {sizeId === 'custom' && <option value="custom">Custom ({d.w} × {d.h})</option>}
                  {DESIGN_SIZES.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.w} × {s.h})</option>)}
                </select>
              </label>
              <div className="dz-title">Background</div>
              <div className="seg">
                {(['color', 'gradient', 'image'] as const).map((t) => (
                  <button key={t} className={d.bg.type === t ? 'active' : ''} onClick={() => change((x) => void (x.bg.type = t))}>{t === 'color' ? 'Colour' : t === 'gradient' ? 'Gradient' : 'Picture'}</button>
                ))}
              </div>
              <div className="dz-row">
                <label className="field"><span>{d.bg.type === 'gradient' ? 'From' : 'Colour'}</span><input type="color" value={toHex(d.bg.colors[0])} onChange={(e) => change((x) => void (x.bg.colors[0] = e.target.value), false)} /></label>
                {d.bg.type === 'gradient' && (
                  <>
                    <label className="field"><span>To</span><input type="color" value={toHex(d.bg.colors[1] ?? d.bg.colors[0])} onChange={(e) => change((x) => void (x.bg.colors[1] = e.target.value), false)} /></label>
                    <label className="field"><span>Angle</span><input type="number" value={d.bg.angle ?? 180} onChange={(e) => change((x) => void (x.bg.angle = Number(e.target.value)), false)} /></label>
                  </>
                )}
              </div>
              {d.bg.type === 'image' && (
                <>
                  <div className="dz-pics">
                    {pictures.map((m) => (
                      <button key={m.id} className={d.bg.mediaId === m.id ? 'active' : ''} onClick={() => change((x) => void (x.bg.mediaId = m.id))}><img src={m.url} alt="" /></button>
                    ))}
                    {!pictures.length && <p className="muted">Add a picture first (Picture button on the left, or the Media tab).</p>}
                  </div>
                  <label className="field"><span>Darken {Math.round((d.bg.dim ?? 0) * 100)}%</span><input type="range" min={0} max={0.85} step={0.05} value={d.bg.dim ?? 0} onChange={(e) => change((x) => void (x.bg.dim = Number(e.target.value)), false)} /></label>
                </>
              )}
              <p className="muted small">Click anything on the design to change it. Drag to move it, and drag the corner dot to resize. Arrow keys nudge, Delete removes, {MOD}D duplicates.</p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function toHex(c?: string) {
  if (c && /^#[0-9a-f]{6}$/i.test(c)) return c;
  if (c && /^#[0-9a-f]{3}$/i.test(c)) return `#${[...c.slice(1)].map((x) => x + x).join('')}`;
  return '#ffffff';
}

function LayerProps({ l, set, pictures, onDelete, onDuplicate, W, H }: { l: DesignLayer; set: (p: Partial<DesignLayer>) => void; pictures: { id: string; url: string; name: string }[]; onDelete: () => void; onDuplicate: () => void; W: number; H: number }) {
  const num = (k: keyof DesignLayer, label: string, min?: number, max?: number) => (
    <label className="field"><span>{label}</span><input type="number" min={min} max={max} value={Math.round(Number(l[k] ?? 0))} onChange={(e) => set({ [k]: Number(e.target.value) } as Partial<DesignLayer>)} /></label>
  );
  return (
    <>
      <div className="dz-title">{l.kind === 'text' ? 'Text' : l.kind === 'image' ? 'Picture' : 'Shape'}</div>
      {l.kind === 'text' && <TextProps l={l} set={set as (p: Partial<DesignText>) => void} />}
      {l.kind === 'image' && <ImageProps l={l} set={set as (p: Partial<DesignImage>) => void} pictures={pictures} />}
      {l.kind === 'shape' && <ShapeProps l={l} set={set as (p: Partial<DesignShape>) => void} />}
      <div className="dz-title">Position</div>
      <div className="dz-row">{num('x', 'X')}{num('y', 'Y')}{num('w', 'Width', 10)}{num('h', 'Height', 1)}</div>
      <div className="dz-row">
        {num('rotate', 'Rotate°', -180, 180)}
        <label className="field"><span>Opacity</span><input type="range" min={0} max={1} step={0.05} value={l.opacity ?? 1} onChange={(e) => set({ opacity: Number(e.target.value) })} /></label>
      </div>
      <div className="dz-row">
        <button className="btn sm" onClick={() => set({ x: Math.round((W - l.w) / 2) })}>Centre across</button>
        <button className="btn sm" onClick={() => set({ y: Math.round((H - l.h) / 2) })}>Centre down</button>
      </div>
      <div className="dz-row">
        <label className="check"><input type="checkbox" checked={!!l.locked} onChange={(e) => set({ locked: e.target.checked })} /> Lock</label>
        <div className="grow" />
        <button className="btn sm" onClick={onDuplicate}><Icon name="copy" size={14} /> Duplicate</button>
        <button className="btn sm danger" onClick={onDelete}><Icon name="trash" size={14} /> Delete</button>
      </div>
    </>
  );
}

function TextProps({ l, set }: { l: DesignText; set: (p: Partial<DesignText>) => void }) {
  return (
    <>
      <textarea id="dz-text" className="dz-text" rows={3} value={l.text} onChange={(e) => set({ text: e.target.value })} />
      <label className="field"><span>Font</span>
        <select value={l.font} onChange={(e) => set({ font: e.target.value })}>{FONTS.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}</select>
      </label>
      <div className="dz-row">
        <label className="field"><span>Size</span><input type="number" min={6} value={l.size} onChange={(e) => set({ size: Number(e.target.value) })} /></label>
        <label className="field"><span>Weight</span>
          <select value={l.weight} onChange={(e) => set({ weight: Number(e.target.value) })}>{[300, 400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}</select>
        </label>
        <label className="field"><span>Colour</span><input type="color" value={toHex(l.color)} onChange={(e) => set({ color: e.target.value })} /></label>
      </div>
      <div className="dz-row">
        <div className="seg">
          {(['left', 'center', 'right'] as const).map((a) => <button key={a} className={l.align === a ? 'active' : ''} onClick={() => set({ align: a })}>{a === 'center' ? 'Centre' : a[0].toUpperCase() + a.slice(1)}</button>)}
        </div>
      </div>
      <div className="dz-row">
        <label className="check"><input type="checkbox" checked={!!l.italic} onChange={(e) => set({ italic: e.target.checked })} /> Italic</label>
        <label className="check"><input type="checkbox" checked={!!l.uppercase} onChange={(e) => set({ uppercase: e.target.checked })} /> CAPS</label>
        <label className="check"><input type="checkbox" checked={!!l.shadow} onChange={(e) => set({ shadow: e.target.checked })} /> Shadow</label>
      </div>
      <div className="dz-row">
        <label className="field"><span>Letter spacing</span><input type="number" value={l.spacing ?? 0} onChange={(e) => set({ spacing: Number(e.target.value) })} /></label>
        <label className="field"><span>Line height</span><input type="number" step={0.05} value={l.lineHeight ?? 1.15} onChange={(e) => set({ lineHeight: Number(e.target.value) })} /></label>
      </div>
    </>
  );
}

function ImageProps({ l, set, pictures }: { l: DesignImage; set: (p: Partial<DesignImage>) => void; pictures: { id: string; url: string }[] }) {
  return (
    <>
      <div className="seg">
        <button className={l.fit === 'cover' ? 'active' : ''} onClick={() => set({ fit: 'cover' })}>Fill</button>
        <button className={l.fit === 'contain' ? 'active' : ''} onClick={() => set({ fit: 'contain' })}>Fit</button>
      </div>
      <label className="field"><span>Round corners</span><input type="number" min={0} value={l.radius ?? 0} onChange={(e) => set({ radius: Number(e.target.value) })} /></label>
      {l.src !== 'logo' && (
        <div className="dz-pics">
          {pictures.map((m) => <button key={m.id} className={l.src === m.id ? 'active' : ''} onClick={() => set({ src: m.id })}><img src={m.url} alt="" /></button>)}
        </div>
      )}
    </>
  );
}

function ShapeProps({ l, set }: { l: DesignShape; set: (p: Partial<DesignShape>) => void }) {
  const transparent = l.fill === 'transparent';
  return (
    <>
      <div className="dz-row">
        <label className="field"><span>Fill</span><input type="color" value={toHex(l.fill)} disabled={transparent} onChange={(e) => set({ fill: e.target.value })} /></label>
        {l.shape !== 'line' && <label className="check"><input type="checkbox" checked={transparent} onChange={(e) => set({ fill: e.target.checked ? 'transparent' : '#ffffff' })} /> No fill</label>}
      </div>
      {l.shape !== 'line' && (
        <div className="dz-row">
          <label className="field"><span>Border</span><input type="color" value={toHex(l.stroke)} onChange={(e) => set({ stroke: e.target.value, strokeWidth: l.strokeWidth || 4 })} /></label>
          <label className="field"><span>Border width</span><input type="number" min={0} value={l.strokeWidth ?? 0} onChange={(e) => set({ strokeWidth: Number(e.target.value) })} /></label>
          {l.shape === 'rect' && <label className="field"><span>Round corners</span><input type="number" min={0} value={l.radius ?? 0} onChange={(e) => set({ radius: Number(e.target.value) })} /></label>}
        </div>
      )}
      {l.shape === 'line' && <label className="field"><span>Thickness</span><input type="number" min={1} value={l.strokeWidth ?? l.h} onChange={(e) => set({ strokeWidth: Number(e.target.value), h: Number(e.target.value) })} /></label>}
    </>
  );
}

