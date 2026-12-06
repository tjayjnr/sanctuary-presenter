import type { GivingInfo, GivingMethod } from '../types';
import { update, useLib } from '../lib/store';
import { defaultGiving } from '../lib/seed';
import { Icon } from '../components/Icon';
import { uid } from '../lib/util';

const setG = (fn: (g: GivingInfo) => void) =>
  update((d) => {
    d.settings.giving = d.settings.giving ?? defaultGiving();
    fn(d.settings.giving);
  });

/** Edits the church's giving details. They are saved once in settings and used by every Giving slide. */
export function GivingFields() {
  const lib = useLib();
  const g = lib.settings.giving ?? defaultGiving();
  const setM = (id: string, p: Partial<GivingMethod>) => setG((x) => Object.assign(x.methods.find((m) => m.id === id)!, p));
  return (
    <div className="giving-fields">
      <p className="muted small" style={{ marginTop: 0 }}>
        Saved once for your church. Every Giving slide uses these details, so update them here and they change everywhere.
      </p>
      <div className="field-row">
        <label className="field">
          <span>Heading</span>
          <input value={g.title} onChange={(e) => setG((x) => void (x.title = e.target.value))} />
        </label>
        <label className="field">
          <span>Line under the heading</span>
          <input value={g.subtitle} onChange={(e) => setG((x) => void (x.subtitle = e.target.value))} />
        </label>
      </div>
      {g.methods.map((m, i) => (
        <div key={m.id} className="giving-method">
          <div className="field-row">
            <label className="field">
              <span>Name</span>
              <input value={m.label} onChange={(e) => setM(m.id, { label: e.target.value })} placeholder="Zelle, Cash App, Bank transfer…" />
            </label>
            <label className="field">
              <span>QR code for (optional link or text)</span>
              <input value={m.qr ?? ''} onChange={(e) => setM(m.id, { qr: e.target.value })} placeholder="https://…" />
            </label>
            <div className="giving-method-actions">
              <button className="icon-btn sm" title="Move up" disabled={i === 0} onClick={() => setG((x) => void x.methods.splice(i - 1, 0, ...x.methods.splice(i, 1)))}>
                <Icon name="up" size={14} />
              </button>
              <button className="icon-btn sm danger" title="Remove" onClick={() => setG((x) => void x.methods.splice(i, 1))}>
                <Icon name="trash" size={14} />
              </button>
            </div>
          </div>
          <label className="field">
            <span>Details (one per line: bank, account name, account number, email, phone…)</span>
            <textarea rows={3} value={m.detail} onChange={(e) => setM(m.id, { detail: e.target.value })} />
          </label>
        </div>
      ))}
      <button className="btn sm" disabled={g.methods.length >= 6} onClick={() => setG((x) => void x.methods.push({ id: uid('g_'), label: 'Cash App', detail: '$YourChurch', qr: '' }))}>
        <Icon name="plus" /> Add a way to give
      </button>
      <label className="field">
        <span>Line at the bottom</span>
        <input value={g.footer} onChange={(e) => setG((x) => void (x.footer = e.target.value))} />
      </label>
    </div>
  );
}
