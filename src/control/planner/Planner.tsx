// Weekly planning: who is serving, what needs doing, and reminders to the team.
import { useEffect, useMemo, useState } from 'react';
import type { Assignment, Person, PlanTask, Service, Team } from '../../types';
import { update, useLib } from '../../lib/store';
import { defaultTasks, defaultTeam, dueTasks, emailLink, nextWeekFrom, niceDate, niceTime, readiness, reminderMessage, rolesFor, smsLink, weeklyDue, whatsappLink, ymd } from '../../lib/planning';
import { Icon } from '../../components/Icon';
import { toast } from '../../components/Toast';
import { nextSunday, uid, today } from '../../lib/util';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const setSvc = (id: string, fn: (s: Service) => void) => update((d) => {
  const s = d.services.find((x) => x.id === id);
  if (s) fn(s);
});
const setTeam = (fn: (t: Team) => void) => update((d) => fn((d.team ??= defaultTeam())));

/** Pops up desktop reminders for tasks that are due and for the weekly planning nudge. */
export function usePlanReminders() {
  const lib = useLib();
  useEffect(() => {
    const tick = () => {
      const due = dueTasks(lib.services);
      for (const { service, task } of due) notify(`Reminder: ${task.text}`, `${service.name}, ${niceDate(service.date)}`);
      if (due.length) update((d) => {
        for (const { service, task } of due) {
          const t = d.services.find((s) => s.id === service.id)?.tasks?.find((x) => x.id === task.id);
          if (t) t.notified = true;
        }
      });
      if (weeklyDue(lib.team)) {
        notify('Time to plan this week’s service', 'Open Plan to pick songs, confirm the team and send reminders.');
        setTeam((t) => void (t.weekly!.lastFired = ymd(new Date())));
      }
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [lib.services, lib.team]);
}

function notify(title: string, body: string) {
  toast(`${title}. ${body}`);
  try {
    if ('Notification' in window) {
      if (Notification.permission === 'granted') new Notification(title, { body });
      else if (Notification.permission !== 'denied') void Notification.requestPermission();
    }
  } catch {
    /* toast already shown */
  }
}

export function Planner({ onClose, startId }: { onClose: () => void; startId?: string }) {
  const lib = useLib();
  const team = lib.team ?? defaultTeam();
  const [view, setView] = useState<'week' | 'team'>('week');
  const sorted = useMemo(() => [...lib.services].sort((a, b) => a.date.localeCompare(b.date)), [lib.services]);
  const now = today();
  const upcoming = sorted.filter((s) => s.date >= now);
  const past = sorted.filter((s) => s.date < now).reverse();
  const [selId, setSelId] = useState(startId ?? upcoming[0]?.id ?? lib.currentServiceId);
  const svc = lib.services.find((s) => s.id === selId) ?? lib.services[0];

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !(e.target as HTMLElement).closest('input, textarea, select') && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const planNext = () => {
    const last = sorted[sorted.length - 1];
    const s: Service = last ? nextWeekFrom(last, false) : { id: uid('svc_'), name: 'Sunday Service', date: nextSunday(), time: '10:00', items: [], team: [], tasks: defaultTasks(nextSunday()) };
    if (s.date < now) {
      s.date = nextSunday();
      s.tasks = defaultTasks(s.date);
    }
    update((d) => void d.services.push(s));
    setSelId(s.id);
    toast(`Planned ${s.name} for ${niceDate(s.date)}`);
  };

  return (
    <div className="designer planner" role="dialog" aria-label="Planning">
      <header className="designer-top">
        <Icon name="calendar" />
        <strong>Planning</strong>
        <div className="seg">
          <button className={view === 'week' ? 'active' : ''} onClick={() => setView('week')}>Services</button>
          <button className={view === 'team' ? 'active' : ''} onClick={() => setView('team')}>Team ({team.people.length})</button>
        </div>
        <div className="grow" />
        <button className="icon-btn" onClick={onClose} aria-label="Close planning"><Icon name="x" /></button>
      </header>
      {view === 'team' ? <TeamView team={team} /> : (
        <div className="planner-body">
          <aside className="designer-side">
            <button className="btn btn-primary sm wide" onClick={planNext}><Icon name="plus" size={14} /> Plan next week</button>
            <div className="dz-title">Coming up</div>
            {!upcoming.length && <p className="muted small">No services planned ahead yet.</p>}
            {upcoming.map((s) => <SvcRow key={s.id} s={s} active={s.id === svc?.id} onClick={() => setSelId(s.id)} />)}
            {past.length > 0 && <div className="dz-title">Earlier</div>}
            {past.slice(0, 12).map((s) => <SvcRow key={s.id} s={s} active={s.id === svc?.id} onClick={() => setSelId(s.id)} />)}
          </aside>
          {svc ? <ServicePlan s={svc} team={team} onNext={() => {
            const n = nextWeekFrom(svc, true);
            update((d) => void d.services.push(n));
            setSelId(n.id);
            toast(`Copied to ${niceDate(n.date)}`);
          }} /> : <div />}
        </div>
      )}
    </div>
  );
}

function SvcRow({ s, active, onClick }: { s: Service; active: boolean; onClick: () => void }) {
  const r = readiness(s);
  return (
    <button className={`plan-row ${active ? 'active' : ''}`} onClick={onClick}>
      <span className="plan-date"><b>{niceDate(s.date, { day: 'numeric' })}</b>{niceDate(s.date, { month: 'short' })}</span>
      <span className="plan-info">
        <strong>{s.name}</strong>
        <span className="muted small">
          {niceDate(s.date, { weekday: 'short' })}{s.time ? ` · ${niceTime(s.time)}` : ''} · {s.items.length} items
        </span>
        <span className="plan-pills">
          {r.team > 0 && <span className={`pill ${r.confirmed === r.team ? 'ok' : r.declined ? 'bad' : ''}`}>{r.confirmed}/{r.team} confirmed</span>}
          {r.tasks > 0 && <span className={`pill ${r.done === r.tasks ? 'ok' : ''}`}>{r.done}/{r.tasks} tasks</span>}
        </span>
      </span>
    </button>
  );
}

function ServicePlan({ s, team, onNext }: { s: Service; team: Team; onNext: () => void }) {
  const lib = useLib();
  const church = lib.settings.branding?.churchName ?? '';
  const people = team.people;
  const serving = useMemo(() => people.filter((p) => rolesFor(s, p.id).length), [people, s]);
  const [msgFor, setMsgFor] = useState<string | null>(null);
  const addRole = (role: string) => setSvc(s.id, (x) => void (x.team ??= []).push({ id: uid('as_'), role, personId: '', status: 'asked' }));
  const setA = (aid: string, p: Partial<Assignment>) => setSvc(s.id, (x) => {
    const a = x.team?.find((y) => y.id === aid);
    if (a) Object.assign(a, p);
  });
  const setT = (tid: string, p: Partial<PlanTask>) => setSvc(s.id, (x) => {
    const t = x.tasks?.find((y) => y.id === tid);
    if (t) Object.assign(t, p);
  });
  const usedRoles = new Set((s.team ?? []).map((a) => a.role));

  return (
    <main className="planner-main">
      <section className="plan-card">
        <div className="plan-head">
          <input className="designer-name" value={s.name} onChange={(e) => setSvc(s.id, (x) => void (x.name = e.target.value))} aria-label="Service name" />
          <div className="grow" />
          <button className="btn sm" onClick={() => update((d) => void (d.currentServiceId = s.id))} disabled={lib.currentServiceId === s.id}>
            {lib.currentServiceId === s.id ? 'Showing in Show' : 'Open in Show'}
          </button>
          <button className="btn sm" onClick={onNext} title="Copy this service, its items and roles to the following week"><Icon name="copy" size={14} /> Copy to next week</button>
        </div>
        <div className="dz-row">
          <label className="field"><span>Date</span><input type="date" value={s.date} onChange={(e) => setSvc(s.id, (x) => void (x.date = e.target.value))} /></label>
          <label className="field"><span>Starts</span><input type="time" value={s.time ?? ''} onChange={(e) => setSvc(s.id, (x) => void (x.time = e.target.value))} /></label>
          <label className="field"><span>Rehearsal</span><input type="datetime-local" value={s.rehearsal ?? ''} onChange={(e) => setSvc(s.id, (x) => void (x.rehearsal = e.target.value || undefined))} /></label>
        </div>
        <label className="field"><span>Notes for the team</span><textarea rows={2} value={s.planNotes ?? ''} placeholder="Theme, dress code, special songs…" onChange={(e) => setSvc(s.id, (x) => void (x.planNotes = e.target.value))} /></label>
      </section>

      <section className="plan-card">
        <div className="plan-head"><h3>Who is serving</h3><div className="grow" />
          <select value="" onChange={(e) => e.target.value && addRole(e.target.value)} aria-label="Add a role">
            <option value="">+ Add a role…</option>
            {team.roles.map((r) => <option key={r} value={r}>{r}{usedRoles.has(r) ? ' (again)' : ''}</option>)}
          </select>
        </div>
        {!(s.team ?? []).length && <p className="muted small">Add the roles you need this week, then pick a person for each. {people.length ? '' : 'Add your people in the Team tab first.'}</p>}
        <table className="plan-table">
          <tbody>
            {(s.team ?? []).map((a) => {
              const fits = people.filter((p) => p.roles.includes(a.role));
              const others = people.filter((p) => !p.roles.includes(a.role));
              return (
                <tr key={a.id}>
                  <td className="plan-role">{a.role}</td>
                  <td>
                    <select value={a.personId} onChange={(e) => setA(a.id, { personId: e.target.value, status: 'asked' })}>
                      <option value="">Nobody yet</option>
                      {fits.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      {others.length > 0 && <optgroup label="Others">{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
                    </select>
                  </td>
                  <td>
                    <div className="seg status-seg">
                      {(['asked', 'confirmed', 'declined'] as const).map((st) => (
                        <button key={st} className={`${a.status === st ? 'active' : ''} st-${st}`} disabled={!a.personId} onClick={() => setA(a.id, { status: st })}>{st === 'asked' ? 'Asked' : st === 'confirmed' ? 'Yes' : 'No'}</button>
                      ))}
                    </div>
                  </td>
                  <td><button className="icon-btn sm" title="Remove" onClick={() => setSvc(s.id, (x) => void (x.team = x.team!.filter((y) => y.id !== a.id)))}><Icon name="trash" size={14} /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="plan-card">
        <div className="plan-head"><h3>Remind the team</h3></div>
        {!serving.length && <p className="muted small">Once people are picked, their reminder messages appear here, ready for WhatsApp, text or email.</p>}
        <div className="plan-people">
          {serving.map((p) => {
            const msg = reminderMessage(s, p, church);
            return (
              <div key={p.id} className="plan-person">
                <div className="plan-person-head">
                  <strong>{p.name}</strong>
                  <span className="muted small">{rolesFor(s, p.id).join(', ')}</span>
                  <div className="grow" />
                  {p.phone && <a className="btn sm" href={whatsappLink(p.phone, msg)} target="_blank" rel="noreferrer">WhatsApp</a>}
                  {p.phone && <a className="btn sm" href={smsLink(p.phone, msg)} target="_blank" rel="noreferrer">Text</a>}
                  {p.email && <a className="btn sm" href={emailLink(p.email, `Serving at ${s.name}, ${niceDate(s.date)}`, msg)} target="_blank" rel="noreferrer">Email</a>}
                  <button className="btn sm" onClick={() => navigator.clipboard.writeText(msg).then(() => toast(`Copied the message for ${p.name}`))}><Icon name="copy" size={14} /> Copy</button>
                  <button className="icon-btn sm" title="Show message" onClick={() => setMsgFor(msgFor === p.id ? null : p.id)}><Icon name={msgFor === p.id ? 'up' : 'down'} size={14} /></button>
                </div>
                {msgFor === p.id && <pre className="plan-msg">{msg}</pre>}
              </div>
            );
          })}
        </div>
      </section>

      <section className="plan-card">
        <div className="plan-head"><h3>To do</h3><div className="grow" />
          {!(s.tasks ?? []).length && <button className="btn sm" onClick={() => setSvc(s.id, (x) => void (x.tasks = defaultTasks(x.date)))}>Add the usual tasks</button>}
          <button className="btn sm" onClick={() => setSvc(s.id, (x) => void (x.tasks ??= []).push({ id: uid('tk_'), text: '', done: false }))}><Icon name="plus" size={14} /> Task</button>
        </div>
        {(s.tasks ?? []).map((t) => (
          <div key={t.id} className={`plan-task ${t.done ? 'done' : ''}`}>
            <input type="checkbox" checked={t.done} onChange={(e) => setT(t.id, { done: e.target.checked })} aria-label="Done" />
            <input className="plan-task-text" value={t.text} placeholder="What needs doing" onChange={(e) => setT(t.id, { text: e.target.value })} />
            <select value={t.personId ?? ''} onChange={(e) => setT(t.id, { personId: e.target.value || undefined })} aria-label="Who">
              <option value="">Anyone</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input type="datetime-local" value={t.due ?? ''} title="A reminder pops up at this time while the app is open" onChange={(e) => setT(t.id, { due: e.target.value || undefined, notified: false })} />
            <button className="icon-btn sm" title="Remove" onClick={() => setSvc(s.id, (x) => void (x.tasks = x.tasks!.filter((y) => y.id !== t.id)))}><Icon name="trash" size={14} /></button>
          </div>
        ))}
      </section>
    </main>
  );
}

function TeamView({ team }: { team: Team }) {
  const [newRole, setNewRole] = useState('');
  const setP = (pid: string, p: Partial<Person>) => setTeam((t) => {
    const x = t.people.find((y) => y.id === pid);
    if (x) Object.assign(x, p);
  });
  const w = team.weekly ?? { on: false, day: 4, time: '18:00' };
  return (
    <div className="planner-main team-view">
      <section className="plan-card">
        <div className="plan-head"><h3>People</h3><div className="grow" />
          <button className="btn sm btn-primary" onClick={() => setTeam((t) => void t.people.push({ id: uid('pp_'), name: '', roles: [] }))}><Icon name="plus" size={14} /> Person</button>
        </div>
        {!team.people.length && <p className="muted small">Add everyone who serves: singers, musicians, sound, media, ushers. Phone numbers make WhatsApp and text reminders one click.</p>}
        {team.people.map((p) => (
          <div key={p.id} className="team-person">
            <div className="dz-row">
              <label className="field"><span>Name</span><input value={p.name} placeholder="Full name" onChange={(e) => setP(p.id, { name: e.target.value })} /></label>
              <label className="field"><span>Phone (with country code)</span><input value={p.phone ?? ''} placeholder="+233 20 000 0000" onChange={(e) => setP(p.id, { phone: e.target.value })} /></label>
              <label className="field"><span>Email</span><input type="email" value={p.email ?? ''} onChange={(e) => setP(p.id, { email: e.target.value })} /></label>
              <button className="icon-btn sm" title="Remove person" onClick={() => window.confirm(`Remove ${p.name || 'this person'}?`) && setTeam((t) => void (t.people = t.people.filter((y) => y.id !== p.id)))}><Icon name="trash" size={14} /></button>
            </div>
            <div className="team-roles">
              {team.roles.map((r) => (
                <button key={r} className={`chip ${p.roles.includes(r) ? 'on' : ''}`} onClick={() => setP(p.id, { roles: p.roles.includes(r) ? p.roles.filter((x) => x !== r) : [...p.roles, r] })}>{r}</button>
              ))}
            </div>
          </div>
        ))}
      </section>
      <section className="plan-card">
        <div className="plan-head"><h3>Roles</h3></div>
        <div className="team-roles">
          {team.roles.map((r) => (
            <span key={r} className="chip on">{r} <button className="chip-x" title={`Remove ${r}`} onClick={() => setTeam((t) => void (t.roles = t.roles.filter((x) => x !== r)))}>×</button></span>
          ))}
        </div>
        <form className="dz-row" onSubmit={(e) => {
          e.preventDefault();
          const r = newRole.trim();
          if (r && !team.roles.includes(r)) setTeam((t) => void t.roles.push(r));
          setNewRole('');
        }}>
          <label className="field"><span>New role</span><input value={newRole} placeholder="e.g. Choir director" onChange={(e) => setNewRole(e.target.value)} /></label>
          <button className="btn sm" type="submit">Add</button>
        </form>
      </section>
      <section className="plan-card">
        <div className="plan-head"><h3>Weekly planning reminder</h3></div>
        <div className="dz-row">
          <label className="check"><input type="checkbox" checked={w.on} onChange={(e) => setTeam((t) => void (t.weekly = { ...w, on: e.target.checked }))} /> Remind me to plan the service every</label>
          <select value={w.day} onChange={(e) => setTeam((t) => void (t.weekly = { ...w, day: Number(e.target.value) }))}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
          <span>at</span>
          <input type="time" value={w.time} onChange={(e) => setTeam((t) => void (t.weekly = { ...w, time: e.target.value }))} />
        </div>
        <p className="muted small">Reminders and task alerts pop up on this computer while the app is open.</p>
      </section>
    </div>
  );
}
