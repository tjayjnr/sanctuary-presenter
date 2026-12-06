// Sidebar tab listing the church's fliers and graphics, with templates to start new ones.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { update, useLib } from '../../lib/store';
import { DESIGN_SIZES, DESIGN_TEMPLATES, newDesign, type DesignSizeId } from '../../lib/designs';
import { DesignView } from '../../components/DesignView';
import { Icon } from '../../components/Icon';
import { uid } from '../../lib/util';
import { Designer, useMediaLookup } from './Designer';

export function DesignsPanel() {
  const lib = useLib();
  const media = useMediaLookup();
  const [size, setSize] = useState<DesignSizeId>('portrait');
  const [open, setOpen] = useState<string | null>(null);
  const designs = lib.designs ?? [];
  const size0 = DESIGN_SIZES.find((s) => s.id === size)!;

  const create = (tpl: string) => {
    const d = newDesign(tpl, size);
    update((x) => void (x.designs ??= []).unshift(d));
    setOpen(d.id);
  };

  return (
    <div className="designs-panel">
      <div className="dz-title">Start a new design</div>
      <label className="field">
        <span>Size</span>
        <select value={size} onChange={(e) => setSize(e.target.value as DesignSizeId)}>
          {DESIGN_SIZES.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.w} × {s.h})</option>)}
        </select>
      </label>
      <div className="dz-templates">
        {DESIGN_TEMPLATES.map((t) => {
          const preview = newDesign(t.id, size);
          const sc = 130 / Math.max(size0.w, size0.h);
          return (
            <button key={t.id} className="dz-tpl" onClick={() => create(t.id)} title={`New ${t.name} design`}>
              <div className="dz-thumb"><DesignView d={preview} media={media} scale={sc} /></div>
              <span>{t.name}</span>
            </button>
          );
        })}
      </div>
      <div className="dz-title">Your designs ({designs.length})</div>
      {!designs.length && <p className="muted small">Nothing yet. Pick a template above to start a flier, a social media post or a screen graphic.</p>}
      <div className="dz-mine">
        {designs.map((d) => (
          <div key={d.id} className="dz-card" onDoubleClick={() => setOpen(d.id)}>
            <button className="dz-thumb" onClick={() => setOpen(d.id)} title="Open"><DesignView d={d} media={media} scale={150 / Math.max(d.w, d.h)} /></button>
            <div className="dz-meta">
              <strong>{d.name}</strong>
              <span className="muted small">{d.w} × {d.h}</span>
              <div className="dz-actions">
                <button className="icon-btn sm" title="Duplicate" onClick={() => update((x) => void x.designs!.unshift({ ...structuredClone(d), id: uid('des_'), name: `${d.name} copy`, updated: Date.now() }))}><Icon name="copy" size={14} /></button>
                <button className="icon-btn sm" title="Delete" onClick={() => confirmDelete(d.id, d.name)}><Icon name="trash" size={14} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {open && createPortal(<Designer id={open} onClose={() => setOpen(null)} />, document.body)}
    </div>
  );
}

function confirmDelete(id: string, name: string) {
  // The app avoids blocking dialogs on outputs; a quick in-place confirm is enough here.
  if (!window.confirm(`Delete "${name}"?`)) return;
  update((x) => void (x.designs = (x.designs ?? []).filter((d) => d.id !== id)));
}
