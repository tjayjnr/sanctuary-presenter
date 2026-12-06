import { describe, expect, it } from 'vitest';
import { encodeWav, stemTempo, SAMPLE_RATE } from './stems';

describe('encodeWav', () => {
  it('writes a 16-bit stereo WAV header and clamps samples', () => {
    const l = new Float32Array([0, 1, -1, 2]);
    const r = new Float32Array([0.5, 0, 0, -2]);
    const w = encodeWav(l, r);
    const v = new DataView(w.buffer);
    const tag = (o: number) => String.fromCharCode(...w.slice(o, o + 4));
    expect(tag(0)).toBe('RIFF');
    expect(tag(8)).toBe('WAVE');
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(SAMPLE_RATE);
    expect(v.getUint32(40, true)).toBe(16);
    expect(w.length).toBe(44 + 16);
    expect(v.getInt16(48, true)).toBe(32767);
    expect(v.getInt16(52, true)).toBe(-32767);
    expect(v.getInt16(56, true)).toBe(32767);
  });
});

describe('stemTempo', () => {
  it('finds the beat of a click track', () => {
    const secs = 20, bpm = 100;
    const l = new Float32Array(SAMPLE_RATE * secs);
    const step = Math.round((SAMPLE_RATE * 60) / bpm);
    for (let i = 0; i < l.length; i += step) for (let k = 0; k < 400; k++) l[i + k] = Math.sin(k / 3) * (1 - k / 400);
    const t = stemTempo(l, l);
    expect(t).toBeDefined();
    expect(Math.abs(t! - bpm)).toBeLessThanOrEqual(2);
  });
});
