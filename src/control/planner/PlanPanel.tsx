// Sidebar view of the coming weeks; opens the full planner.
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLib } from '../../lib/store';
import { niceDate, niceTime, readiness } from '../../lib/planning';
import { today } from '../../lib/util';
import { Icon } from '../../components/Icon';
import { Planner } from './Planner';
import { ArchiveDialog } from './ArchiveDialog';

export function PlanPanel() {
  const lib = useLib();
  const [open, setOpen] = useState<{ id?: string } | null>(null);
  const [archive, setArchive] = useState(false);
  const now = today();
  const upcoming = useMemo(() => [...lib.services].filter((s) => s.date >= now).sort((a, b) => a.date.localeCompare(b.date)), [lib.services, now]);
  const openTasks = upcoming.flatMap((s) => (s.tasks ?? []).filter((t) => !t.done).map((t) => ({ s, t }))).slice(0, 6);
  const people = lib.team?.people.length ?? 0;

  return (
    <div className="designs-panel">
      <button className="btn btn-primary wide" onClick={() => setOpen({})}><Icon name="calendar" size={14} /> Open planning</button>
      <button className="btn wide" style={{ marginTop: 6 }} onClick={() => setArchive(true)}><Icon name="upload" size={14} /> Service archive (Google Drive)</button>
      <p className="muted small" style={{ marginTop: 8 }}>{people ? `${people} people on the team.` : 'Add your team, assign roles each week and send reminders by WhatsApp, text or email.'}</p>
      <div className="dz-title">Coming up</div>
      {!upcoming.length && <p className="muted small">Nothing planned ahead. Open planning and click “Plan next week”.</p>}
      {upcoming.slice(0, 8).map((s) => {
        const r = readiness(s);
        return (
          <button key={s.id} className="plan-row" onClick={() => setOpen({ id: s.id })}>
            <span className="plan-date"><b>{niceDate(s.date, { day: 'numeric' })}</b>{niceDate(s.date, { month: 'short' })}</span>
            <span className="plan-info">
              <strong>{s.name}</strong>
              <span className="muted small">{niceDate(s.date, { weekday: 'short' })}{s.time ? ` · ${niceTime(s.time)}` : ''}</span>
              <span className="plan-pills">
                {r.team > 0 && <span className={`pill ${r.confirmed === r.team ? 'ok' : r.declined ? 'bad' : ''}`}>{r.confirmed}/{r.team} team</span>}
                {r.tasks > 0 && <span className={`pill ${r.done === r.tasks ? 'ok' : ''}`}>{r.done}/{r.tasks} tasks</span>}
              </span>
            </span>
          </button>
        );
      })}
      {openTasks.length > 0 && <div className="dz-title">To do</div>}
      {openTasks.map(({ s, t }) => (
        <div key={t.id} className="plan-mini-task"><span>{t.text || 'Untitled task'}</span><span className="muted small">{s.name}, {niceDate(s.date, { day: 'numeric', month: 'short' })}</span></div>
      ))}
      {archive && <ArchiveDialog onClose={() => setArchive(false)} />}
      {open && createPortal(<Planner startId={open.id} onClose={() => setOpen(null)} />, document.body)}
    </div>
  );
}
