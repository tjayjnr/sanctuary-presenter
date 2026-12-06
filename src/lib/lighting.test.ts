import { describe, expect, it } from 'vitest';
import type { Fixture, LightScene } from '../types';
import { defaultLighting, overlaps, sceneForItem, sceneFrame } from './lighting';

const fx: Fixture[] = [
  { id: 'a', name: 'Dim', address: 1, kind: 'dimmer' },
  { id: 'b', name: 'LED', address: 2, kind: 'drgb' },
  { id: 'c', name: 'RGBW', address: 10, kind: 'rgbw' },
];
const scene: LightScene = { id: 's', name: 'S', all: { intensity: 50, color: '#ff8000' }, levels: { c: { intensity: 100, color: '#ffffff' } } };

describe('lighting', () => {
  it('turns a scene into DMX values', () => {
    const f = sceneFrame(scene, fx);
    expect(f[0]).toBe(128); // dimmer at 50%
    expect(f.slice(1, 5)).toEqual([128, 255, 128, 0]); // dimmer channel, then colour
    expect(f.slice(9, 13)).toEqual([0, 0, 0, 255]); // white goes to the W channel
    expect(f).toHaveLength(512);
  });
  it('applies the master level', () => {
    expect(sceneFrame(scene, fx, 0)[0]).toBe(0);
  });
  it('finds overlapping fixtures', () => {
    expect(overlaps([...fx, { id: 'd', name: 'x', address: 4, kind: 'dimmer' }]).sort()).toEqual(['b', 'd']);
    expect(overlaps(fx)).toEqual([]);
  });
  it('picks a scene for items', () => {
    const l = { ...defaultLighting(), follow: true };
    expect(sceneForItem({ id: '1', type: 'song', songId: 'x' }, l)).toBe('sc_worship');
    expect(sceneForItem({ id: '1', type: 'song', songId: 'x', light: 'sc_prayer' }, l)).toBe('sc_prayer');
    expect(sceneForItem({ id: '1', type: 'song', songId: 'x' }, { ...l, follow: false })).toBeNull();
  });
});
