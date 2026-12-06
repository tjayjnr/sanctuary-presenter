// Multitrack player for split stems: each stem has its own volume, mute and solo; tempo changes
// keep the pitch, and a key change moves the pitch without changing the tempo.
import { STEM_NAMES, type StemName } from './stems';

// Delay-line pitch shifter: two read heads sweep through a short buffer and cross-fade, which
// raises or lowers the pitch by `ratio` while keeping the timing. Good for a few semitones.
const WORKLET = `
class PitchShift extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'ratio', defaultValue: 1, minValue: 0.5, maxValue: 2 }]; }
  constructor() {
    super();
    this.N = 8192; this.win = 2400; this.w = 0; this.phase = 0;
    this.buf = [new Float32Array(this.N), new Float32Array(this.N)];
  }
  read(ch, delay) {
    let p = this.w - delay; while (p < 0) p += this.N;
    const i = Math.floor(p), f = p - i, b = this.buf[ch];
    return b[i % this.N] * (1 - f) + b[(i + 1) % this.N] * f;
  }
  process(inputs, outputs, params) {
    const inp = inputs[0], out = outputs[0];
    if (!out.length) return true;
    const n = out[0].length;
    for (let k = 0; k < n; k++) {
      const ratio = params.ratio.length > 1 ? params.ratio[k] : params.ratio[0];
      for (let ch = 0; ch < 2; ch++) this.buf[ch][this.w] = inp[ch] ? inp[ch][k] : (inp[0] ? inp[0][k] : 0);
      this.phase += (1 - ratio) / this.win;
      this.phase -= Math.floor(this.phase);
      const p2 = (this.phase + 0.5) % 1;
      const g1 = 0.5 - 0.5 * Math.cos(2 * Math.PI * this.phase), g2 = 1 - g1;
      for (let ch = 0; ch < out.length; ch++) {
        const c = Math.min(ch, 1);
        out[ch][k] = this.read(c, this.phase * this.win + 2) * g1 + this.read(c, p2 * this.win + 2) * g2;
      }
      this.w = (this.w + 1) % this.N;
    }
    return true;
  }
}
registerProcessor('pitch-shift', PitchShift);
`;

export interface StemMix {
  volume: number;
  mute: boolean;
  solo: boolean;
}

export class MultitrackPlayer {
  ctx: AudioContext;
  private els = new Map<StemName, HTMLAudioElement>();
  private gains = new Map<StemName, GainNode>();
  private bus: GainNode;
  private out: GainNode;
  private shift: AudioWorkletNode | null = null;
  private sync = 0;
  mix: Record<StemName, StemMix>;
  rate = 1;
  semitones = 0;
  onTime?: (t: number, dur: number, playing: boolean) => void;

  private constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.out = ctx.createGain();
    this.out.connect(ctx.destination);
    this.mix = Object.fromEntries(STEM_NAMES.map((s) => [s, { volume: 0.9, mute: false, solo: false }])) as Record<StemName, StemMix>;
  }

  static async create(urls: Record<StemName, string>, master: number) {
    const p = new MultitrackPlayer(new AudioContext({ latencyHint: 'playback' }));
    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      await p.ctx.audioWorklet.addModule(url);
      p.shift = new AudioWorkletNode(p.ctx, 'pitch-shift', { outputChannelCount: [2] });
      p.bus.connect(p.shift).connect(p.out);
    } catch {
      p.bus.connect(p.out); // key change unavailable, everything else works
    }
    p.out.gain.value = master;
    for (const s of STEM_NAMES) {
      const el = new Audio();
      el.src = urls[s];
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      el.preservesPitch = true;
      const g = p.ctx.createGain();
      p.ctx.createMediaElementSource(el).connect(g).connect(p.bus);
      p.els.set(s, el);
      p.gains.set(s, g);
    }
    p.applyMix();
    const lead = p.els.get('drums')!;
    lead.addEventListener('ended', () => p.pause());
    p.sync = window.setInterval(() => {
      const t = lead.currentTime;
      if (!lead.paused) for (const el of p.els.values()) if (el !== lead && Math.abs(el.currentTime - t) > 0.04) el.currentTime = t;
      p.onTime?.(t, Number.isFinite(lead.duration) ? lead.duration : 0, !lead.paused);
    }, 250);
    await Promise.all([...p.els.values()].map((el) => new Promise((r) => (el.readyState >= 2 ? r(null) : el.addEventListener('canplay', () => r(null), { once: true })))));
    return p;
  }

  get playing() {
    return !this.els.get('drums')!.paused;
  }

  applyMix() {
    const anySolo = STEM_NAMES.some((s) => this.mix[s].solo);
    for (const s of STEM_NAMES) {
      const m = this.mix[s];
      const on = anySolo ? m.solo : !m.mute;
      this.gains.get(s)!.gain.setTargetAtTime(on ? m.volume : 0, this.ctx.currentTime, 0.03);
    }
  }

  setMaster(v: number) {
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  setRate(r: number) {
    this.rate = Math.max(0.5, Math.min(1.5, r));
    for (const el of this.els.values()) el.playbackRate = this.rate;
  }

  setKey(semi: number) {
    this.semitones = Math.max(-6, Math.min(6, Math.round(semi)));
    this.shift?.parameters.get('ratio')!.setTargetAtTime(Math.pow(2, this.semitones / 12), this.ctx.currentTime, 0.02);
  }

  get canChangeKey() {
    return !!this.shift;
  }

  async play() {
    await this.ctx.resume();
    const t = this.els.get('drums')!.currentTime;
    for (const el of this.els.values()) el.currentTime = t;
    await Promise.all([...this.els.values()].map((el) => el.play().catch(() => {})));
  }

  pause() {
    for (const el of this.els.values()) el.pause();
  }

  seek(t: number) {
    for (const el of this.els.values()) el.currentTime = Math.max(0, t);
  }

  close() {
    clearInterval(this.sync);
    this.pause();
    for (const el of this.els.values()) el.src = '';
    void this.ctx.close();
  }
}
