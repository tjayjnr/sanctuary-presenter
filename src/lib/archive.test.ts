import { describe, expect, it } from 'vitest';
import type { Library, Service } from '../types';
import { archiveFolderName, buildArchive, servicesToArchive } from './archive';

const lib = {
  songs: [{ id: 's1', title: 'Test Song', author: 'Someone', copyright: 'Public Domain', ccli: '', key: 'G', text: '[Verse 1]\nLine one', arrangement: '', linesPerSlide: 4, updatedAt: 0 }],
  media: [],
  settings: { giving: null },
  team: { people: [{ id: 'p1', name: 'Kofi', roles: [] }], roles: [] },
  services: [] as Service[],
} as unknown as Library;

const svc: Service = {
  id: 'v1',
  name: 'Sunday Service',
  date: '2026-12-06',
  time: '09:30',
  items: [
    { id: 'h', type: 'header', title: 'Worship' },
    { id: 'a', type: 'song', songId: 's1' },
    { id: 'b', type: 'countdown', seconds: 300, label: '' },
  ],
  sermon: { title: 'Hope', notes: 'Point 1\n---\nPoint 2' },
  team: [{ id: 't', role: 'Keys', personId: 'p1', status: 'confirmed' }],
};

describe('service archive', () => {
  it('builds the files', () => {
    const files = buildArchive(svc, lib);
    const names = files.map((f) => f.name);
    expect(names).toEqual(['Order of service.txt', 'Songs.txt', 'Sermon notes.txt', 'Team.txt', 'service.json']);
    const order = files[0].text;
    expect(order).toContain('== Worship ==');
    expect(order).toContain('1. Test Song  (Song)');
    expect(order).toContain('2. Countdown 5 min');
    expect(files[2].text).not.toContain('---');
    expect(files[3].text).toContain('Keys: Kofi (confirmed)');
    expect(JSON.parse(files[4].text).service.id).toBe('v1');
  });
  it('names the folder by date and name', () => {
    expect(archiveFolderName(svc)).toBe('2026-12-06 Sunday Service');
  });
  it('lists past services not yet archived', () => {
    const l = { ...lib, services: [svc, { ...svc, id: 'v2', date: '2026-12-20' }, { ...svc, id: 'v3', date: '2026-11-29', items: [] }], archive: { mode: 'folder', auto: true, done: {} } } as Library;
    expect(servicesToArchive(l, '2026-12-10').map((s) => s.id)).toEqual(['v1']);
    l.archive!.done.v1 = 'x';
    expect(servicesToArchive(l, '2026-12-10')).toEqual([]);
  });
});
