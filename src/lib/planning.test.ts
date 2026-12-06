import { describe, expect, it } from 'vitest';
import type { Service, Team } from '../types';
import { addDays, dueTasks, listJoin, nextWeekFrom, readiness, reminderMessage, weeklyDue, whatsappLink } from './planning';

const svc: Service = {
  id: 's1',
  name: 'Sunday Service',
  date: '2026-12-13',
  time: '10:00',
  items: [{ id: 'i1', type: 'header', title: 'Worship' }],
  team: [
    { id: 'a1', role: 'Keys', personId: 'p1', status: 'confirmed' },
    { id: 'a2', role: 'Vocals', personId: 'p1', status: 'asked' },
    { id: 'a3', role: 'Sound', personId: 'p2', status: 'declined' },
  ],
  tasks: [
    { id: 't1', text: 'Slides', due: '2026-12-10T19:00', done: false },
    { id: 't2', text: 'Done one', due: '2026-12-09T19:00', done: true },
  ],
};

describe('planning', () => {
  it('adds days across months', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  });
  it('joins lists naturally', () => {
    expect(listJoin(['Keys'])).toBe('Keys');
    expect(listJoin(['Keys', 'Vocals', 'Drums'])).toBe('Keys, Vocals and Drums');
  });
  it('writes a reminder naming the roles', () => {
    const m = reminderMessage(svc, { id: 'p1', name: 'Ama Mensah', roles: [] });
    expect(m).toContain('Hi Ama');
    expect(m).toContain('Keys and Vocals');
  });
  it('builds a WhatsApp link with digits only', () => {
    expect(whatsappLink('+233 (20) 123-4567', 'hi there')).toBe('https://wa.me/233201234567?text=hi%20there');
  });
  it('finds due tasks once', () => {
    expect(dueTasks([svc], new Date('2026-12-10T19:01')).map((x) => x.task.id)).toEqual(['t1']);
    expect(dueTasks([svc], new Date('2026-12-10T18:59'))).toEqual([]);
  });
  it('fires the weekly nudge once a day after its time', () => {
    const team: Team = { people: [], roles: [], weekly: { on: true, day: 4, time: '18:00' } };
    const thu = new Date(2026, 11, 10, 18, 30);
    expect(weeklyDue(team, thu)).toBe(true);
    expect(weeklyDue({ ...team, weekly: { ...team.weekly!, lastFired: '2026-12-10' } }, thu)).toBe(false);
    expect(weeklyDue(team, new Date(2026, 11, 10, 17, 0))).toBe(false);
  });
  it('copies a service into next week with people re-asked', () => {
    const n = nextWeekFrom(svc, true);
    expect(n.date).toBe('2026-12-20');
    expect(n.items).toHaveLength(1);
    expect(n.items[0].id).not.toBe('i1');
    expect(n.team!.every((a) => a.status === 'asked')).toBe(true);
  });
  it('measures readiness', () => {
    expect(readiness(svc)).toMatchObject({ confirmed: 1, declined: 1, team: 3, done: 1, tasks: 2 });
  });
});
