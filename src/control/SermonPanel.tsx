import { useState } from 'react';
import { update, useLib } from '../lib/store';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useCtl } from './ControlApp';

export function sermonToPages(notes: string): string[] {
  return notes
    .split(/^\s*---\s*$/m)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** The preacher's notes, shown on the stage display one page at a time. */
export function SermonPanel() {
  const lib = useLib();
  const ctl = useCtl();
  const svc = lib.services.find((s) => s.id === lib.currentServiceId);
  const [edit, setEdit] = useState(false);
  const { on, page, pages } = ctl.notes;
  return (
    <div className="alert-panel">
      <div className="timer-head">
        <Icon name="text" />
        <span>Sermon notes on stage</span>
        <span className="grow" />
        <button className="icon-btn sm" title="Write or paste the notes" onClick={() => setEdit(true)}>
          <Icon name="edit" size={14} />
        </button>
      </div>
      {pages.length === 0 ? (
        <button className="btn sm" onClick={() => setEdit(true)}>
          <Icon name="plus" /> Add the preacher's notes
        </button>
      ) : (
        <>
          <div className="notes-peek">{pages[page]}</div>
          <div className="timer-row">
            <label className="check small">
              <input type="checkbox" checked={on} onChange={(e) => ctl.setNotes({ on: e.target.checked })} /> Show on stage
            </label>
            <span className="grow" />
            <button className="icon-btn sm" disabled={page <= 0} onClick={() => ctl.setNotes({ page: page - 1 })} title="Previous page">
              <Icon name="left" size={14} />
            </button>
            <span className="muted small">
              {page + 1} / {pages.length}
            </span>
            <button className="icon-btn sm" disabled={page >= pages.length - 1} onClick={() => ctl.setNotes({ page: page + 1 })} title="Next page">
              <Icon name="right" size={14} />
            </button>
          </div>
        </>
      )}
      {edit && svc && <NotesEditor svcId={svc.id} initial={svc.sermon ?? { title: '', notes: '' }} onClose={() => setEdit(false)} />}
    </div>
  );
}

function NotesEditor({ svcId, initial, onClose }: { svcId: string; initial: { title: string; speaker?: string; notes: string }; onClose: () => void }) {
  const [v, setV] = useState(initial);
  const save = () => {
    update((d) => {
      const s = d.services.find((x) => x.id === svcId);
      if (s) s.sermon = v.notes.trim() || v.title.trim() ? v : undefined;
    });
    onClose();
  };
  return (
    <Modal
      title="Sermon notes"
      wide
      onClose={onClose}
      footer={
        <>
          <span className="muted small grow">Only the stage display shows these, never the audience screens.</span>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save}>
            Save
          </button>
        </>
      }
    >
      <div className="field-row">
        <label className="field">
          <span>Sermon title</span>
          <input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} autoFocus />
        </label>
        <label className="field">
          <span>Preacher</span>
          <input value={v.speaker ?? ''} onChange={(e) => setV({ ...v, speaker: e.target.value })} />
        </label>
      </div>
      <label className="field">
        <span>Notes (a line with --- starts a new page on the stage display)</span>
        <textarea rows={16} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} placeholder={'Introduction\n- opening story\n---\nPoint 1\n- key verse\n---\nPoint 2'} />
      </label>
    </Modal>
  );
}
