// Weekly planning: team roles, who is serving, tasks, and the reminder messages sent to the team.
import type { Person, PlanTask, Service, Team } from '../types';
import { uid } from './util';

export const DEFAULT_ROLES = [
  'Worship leader',
  'Vocals',
  'Keys',
  'Guitar',
  'Bass',
  'Drums',
  'Sound',
  'Projection',
  'Livestream',
  'Camera',
  'Preacher',
  'MC / Host',
  'Ushers',
  'Prayer',
  'Kids church',
];

export function defaultTeam(): Team {
  return { people: [], roles: [...DEFAULT_ROLES], weekly: { on: false, day: 4, time: '18:00' } };
}

/** Starter task list for a new week. */
export function defaultTasks(date: string): PlanTask[] {
  const before = (days: number, time: string) => {
    const d = parseDate(date);
    d.setDate(d.getDate() - days);
    return `${ymd(d)}T${time}`;
  };
  return [
    { id: uid('tk_'), text: 'Confirm the song list with the worship leader', due: before(4, '19:00'), done: false },
    { id: uid('tk_'), text: 'Get sermon title, notes and scriptures from the preacher', due: before(3, '19:00'), done: false },
    { id: uid('tk_'), text: 'Build the announcement slides', due: before(2, '19:00'), done: false },
    { id: uid('tk_'), text: 'Send reminders to everyone serving', due: before(2, '18:00'), done: false },
  ];
}

export const parseDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function addDays(date: string, days: number) {
  const d = parseDate(date);
  d.setDate(d.getDate() + days);
  return ymd(d);
}

export function niceDate(date: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return parseDate(date).toLocaleDateString(undefined, opts);
}

export function niceTime(t?: string) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const d = new Date(2000, 0, 1, h, m);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** The roles a person serves in this service. */
export function rolesFor(s: Service, personId: string) {
  return (s.team ?? []).filter((a) => a.personId === personId && a.status !== 'declined').map((a) => a.role);
}

/** A short, friendly message reminding one person that they are serving. */
export function reminderMessage(s: Service, p: Person, church = '') {
  const roles = rolesFor(s, p.id);
  const first = p.name.split(/\s+/)[0] || p.name;
  const when = `${niceDate(s.date)}${s.time ? ` at ${niceTime(s.time)}` : ''}`;
  const lines = [
    `Hi ${first}, this is a reminder that you are serving${roles.length ? ` as ${listJoin(roles)}` : ''} at ${s.name}${church ? ` (${church})` : ''} on ${when}.`,
  ];
  if (s.rehearsal) {
    const [d, t] = s.rehearsal.split('T');
    lines.push(`Rehearsal: ${niceDate(d, { weekday: 'long', day: 'numeric', month: 'short' })}${t ? ` at ${niceTime(t)}` : ''}.`);
  }
  if (s.planNotes?.trim()) lines.push(s.planNotes.trim());
  lines.push('Please reply to confirm. Thank you for serving!');
  return lines.join('\n');
}

export function listJoin(xs: string[]) {
  if (xs.length <= 1) return xs[0] ?? '';
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

export function whatsappLink(phone: string, text: string) {
  const digits = phone.replace(/[^\d]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
export function smsLink(phone: string, text: string) {
  return `sms:${phone.replace(/[^\d+]/g, '')}?body=${encodeURIComponent(text)}`;
}
export function emailLink(email: string, subject: string, text: string) {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}

/** Tasks whose reminder time has come and that have not popped up yet. */
export function dueTasks(services: Service[], now = new Date()) {
  const out: { service: Service; task: PlanTask }[] = [];
  for (const s of services) for (const t of s.tasks ?? []) if (!t.done && !t.notified && t.due && new Date(t.due) <= now) out.push({ service: s, task: t });
  return out;
}

/** True when the weekly "plan the next service" nudge should fire now. */
export function weeklyDue(team: Team | undefined, now = new Date()) {
  const w = team?.weekly;
  if (!w?.on) return false;
  if (now.getDay() !== w.day) return false;
  const [h, m] = w.time.split(':').map(Number);
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return false;
  return w.lastFired !== ymd(now);
}

/** Copy a service into the following week: same items and roles, people kept as "asked". */
export function nextWeekFrom(s: Service, keepItems: boolean): Service {
  const date = addDays(s.date, 7);
  return {
    id: uid('svc_'),
    name: s.name,
    date,
    time: s.time || '10:00',
    items: keepItems ? structuredClone(s.items).map((i) => ({ ...i, id: uid('it_') })) : [],
    team: (s.team ?? []).map((a) => ({ ...a, id: uid('as_'), status: 'asked' as const })),
    tasks: defaultTasks(date),
    rehearsal: s.rehearsal ? `${addDays(s.rehearsal.split('T')[0], 7)}T${s.rehearsal.split('T')[1] ?? '18:00'}` : undefined,
  };
}

/** How ready a service is: confirmed people and finished tasks. */
export function readiness(s: Service) {
  const team = s.team ?? [];
  const tasks = s.tasks ?? [];
  return {
    confirmed: team.filter((a) => a.status === 'confirmed').length,
    declined: team.filter((a) => a.status === 'declined').length,
    team: team.length,
    done: tasks.filter((t) => t.done).length,
    tasks: tasks.length,
    open: team.filter((a) => !a.personId).length,
  };
}
