import { describe, expect, it } from 'vitest';
import { estimateTempo, median, onsetEnvelope, tapTempo } from './tempo';

/** Loudness series with a hit every beat (and a softer off-beat), plus a little noise. */
function pulses(bpm: number, seconds: number, rate: number, seed = 1) {
  let r = seed;
  const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const e: number[] = [];
  const period = (60 / bpm) * rate;
  for (let i = 0; i < seconds * rate; i++) {
    const ph = (i % period) / period;
    const hit = ph < 0.08 ? 1 : ph > 0.5 && ph < 0.56 ? 0.35 : 0;
    e.push(0.05 + hit + rand() * 0.08);
  }
  return e;
}

describe('tempo', () => {
  for (const bpm of [72, 96, 120, 138]) {
    it(`finds ${bpm} BPM`, () => {
      const r = estimateTempo(onsetEnvelope(pulses(bpm, 10, 100)), 100);
      expect(r).not.toBeNull();
      expect(Math.abs(r!.bpm - bpm)).toBeLessThan(bpm * 0.03);
    });
  }
  it('returns null for silence', () => {
    expect(estimateTempo(onsetEnvelope(new Array(1000).fill(0.1)), 100)).toBeNull();
  });
  it('tap tempo averages taps and resets after a pause', () => {
    expect(tapTempo([0, 500, 1000, 1500])).toBe(120);
    expect(tapTempo([0, 500, 5000, 5600, 6200])).toBe(100);
    expect(tapTempo([0])).toBeNull();
  });
  it('median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
});

import { parseKey } from './engine';
describe('parseKey', () => {
  it('reads song keys', () => {
    expect(parseKey('Bb')).toEqual({ key: 'Bb', minor: false });
    expect(parseKey('F#m')).toEqual({ key: 'F#', minor: true });
    expect(parseKey('Ebmaj7')).toEqual({ key: 'Eb', minor: false });
    expect(parseKey('a minor')).toEqual({ key: 'A', minor: true });
    expect(parseKey('')).toBeNull();
  });
});
