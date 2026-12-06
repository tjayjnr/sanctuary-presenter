// Worship band toolkit sound engine: click, pads and drum loops, all synthesised in the browser
// (no samples), on one clock so loops always follow the current tempo.

export type LoopStyle = 'simple' | 'ballad' | 'gospel' | 'highlife' | 'afrobeat' | 'praise68';
export const LOOP_STYLES: { id: LoopStyle; name: string; steps: number; perBeat: number }[] = [
  { id: 'simple', name: 'Simple 4/4', steps: 16, perBeat: 4 },
  { id: 'ballad', name: 'Worship ballad', steps: 16, perBeat: 4 },
  { id: 'gospel', name: 'Gospel shuffle', steps: 12, perBeat: 3 },
  { id: 'highlife', name: 'Highlife', steps: 16, perBeat: 4 },
  { id: 'afrobeat', name: 'Afrobeat', steps: 16, perBeat: 4 },
  { id: 'praise68', name: 'Praise 6/8', steps: 12, perBeat: 3 },
];

type Inst = 'kick' | 'snare' | 'hat' | 'bell' | 'shaker' | 'clap';
// One string per instrument, one character per step: x = hit, o = soft hit, . = rest.
const PATTERNS: Record<LoopStyle, Partial<Record<Inst, string>>> = {
  simple: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' },
  ballad: { kick: 'x.........x.....', snare: '........x.......', hat: 'o...o...o...o...', shaker: '..o...o...o...o.' },
  gospel: { kick: 'x.....x.o...', snare: '...x.....x..', hat: 'x.ox.ox.ox.o' },
  highlife: { kick: 'x.....x...x.....', clap: '....x.......x...', bell: 'x.x.x..x.x.x..x.', shaker: 'oxoxoxoxoxoxoxox' },
  afrobeat: { kick: 'x..x....x.x.....', snare: '....x..o....x...', hat: 'xoxoxoxoxoxoxoxo', shaker: '..x...x...x...x.' },
  praise68: { kick: 'x.....x.....', snare: '...x.....x..', hat: 'xoxxoxxoxxox' },
};

export const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

/** "Bb", "F#m", "Ebmaj" -> { key, minor } or null. */
export function parseKey(k: string): { key: string; minor: boolean } | null {
  const m = /^\s*([A-G])([#b]?)\s*(m(?!aj)|min|minor)?/i.exec(k || '');
  if (!m) return null;
  const name = m[1].toUpperCase() + (m[2] || '');
  const n = NOTE[name];
  if (n === undefined) return null;
  return { key: KEYS[n], minor: !!m[3] };
}

export interface EngineState {
  bpm: number;
  beats: number; // beats per bar for the click
  click: { on: boolean; volume: number; accent: boolean };
  pad: { on: boolean; volume: number; key: string; minor: boolean; warmth: number };
  loop: { on: boolean; volume: number; style: LoopStyle };
  master: number;
}

export class BandEngine {
  ctx: AudioContext;
  private out: GainNode;
  private clickBus: GainNode;
  private loopBus: GainNode;
  private padBus: GainNode;
  private noise: AudioBuffer;
  private timer = 0;
  private nextTime = 0;
  private step = 0;
  private beatStep = 0;
  private pad: { stop(at: number): void } | null = null;
  private padSig = '';
  s: EngineState;
  onBeat?: (beat: number, at: number) => void;

  constructor(s: EngineState) {
    this.s = s;
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.out = this.ctx.createGain();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    this.out.connect(comp).connect(this.ctx.destination);
    this.clickBus = this.bus();
    this.loopBus = this.bus();
    this.padBus = this.bus();
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.apply(s);
  }

  private bus() {
    const g = this.ctx.createGain();
    g.connect(this.out);
    return g;
  }

  /** Update settings; sound follows on the next step. */
  apply(s: EngineState) {
    this.s = s;
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(s.master, t, 0.05);
    this.clickBus.gain.setTargetAtTime(s.click.on ? s.click.volume : 0, t, 0.02);
    this.loopBus.gain.setTargetAtTime(s.loop.on ? s.loop.volume : 0, t, 0.05);
    this.padBus.gain.setTargetAtTime(s.pad.volume, t, 0.2);
    const sig = s.pad.on ? `${s.pad.key}${s.pad.minor}${s.pad.warmth}` : '';
    if (sig !== this.padSig) {
      this.padSig = sig;
      this.pad?.stop(t);
      this.pad = s.pad.on ? this.startPad(s.pad.key, s.pad.minor, s.pad.warmth) : null;
    }
  }

  start() {
    void this.ctx.resume();
    this.nextTime = this.ctx.currentTime + 0.08;
    this.step = 0;
    this.beatStep = 0;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  /** Bring the loop and click back to beat one on the next step. */
  restartBar() {
    this.step = 0;
    this.beatStep = 0;
  }

  close() {
    clearInterval(this.timer);
    this.pad?.stop(this.ctx.currentTime);
    const c = this.ctx;
    this.out.gain.setTargetAtTime(0, c.currentTime, 0.1);
    setTimeout(() => void c.close(), 600);
  }

  private schedule() {
    const style = LOOP_STYLES.find((x) => x.id === this.s.loop.style) ?? LOOP_STYLES[0];
    const per = style.perBeat;
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      const at = this.nextTime;
      const inBeat = this.step % per;
      if (inBeat === 0) {
        const beat = this.beatStep % Math.max(1, this.s.beats);
        if (this.s.click.on) this.click(at, beat === 0 && this.s.click.accent);
        this.onBeat?.(beat, at);
        this.beatStep++;
      }
      if (this.s.loop.on) {
        const pat = PATTERNS[style.id];
        const i = this.step % style.steps;
        for (const [inst, p] of Object.entries(pat) as [Inst, string][]) {
          const ch = p[i % p.length];
          if (ch === 'x' || ch === 'o') this.hit(inst, at, ch === 'x' ? 1 : 0.45);
        }
      }
      this.step++;
      this.nextTime += 60 / Math.max(30, Math.min(260, this.s.bpm)) / per;
    }
  }

  private env(g: GainNode, at: number, peak: number, decay: number) {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  }

  private click(at: number, accent: boolean) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.value = accent ? 1760 : 1100;
    o.type = 'square';
    this.env(g, at, accent ? 0.5 : 0.3, 0.05);
    o.connect(g).connect(this.clickBus);
    o.start(at);
    o.stop(at + 0.06);
  }

  private noiseHit(at: number, dest: AudioNode, type: BiquadFilterType, freq: number, q: number, peak: number, decay: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    this.env(g, at, peak, decay);
    src.connect(f).connect(g).connect(dest);
    src.start(at, Math.random() * 0.5);
    src.stop(at + decay + 0.02);
  }

  private hit(inst: Inst, at: number, vel: number) {
    const c = this.ctx;
    const bus = this.loopBus;
    if (inst === 'kick') {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.setValueAtTime(140, at);
      o.frequency.exponentialRampToValueAtTime(45, at + 0.12);
      this.env(g, at, 0.9 * vel, 0.35);
      o.connect(g).connect(bus);
      o.start(at);
      o.stop(at + 0.4);
    } else if (inst === 'snare') {
      this.noiseHit(at, bus, 'bandpass', 1800, 0.8, 0.5 * vel, 0.18);
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.setValueAtTime(220, at);
      this.env(g, at, 0.25 * vel, 0.08);
      o.connect(g).connect(bus);
      o.start(at);
      o.stop(at + 0.1);
    } else if (inst === 'clap') {
      for (const d of [0, 0.012, 0.024]) this.noiseHit(at + d, bus, 'bandpass', 1300, 1.2, 0.35 * vel, 0.12);
    } else if (inst === 'hat') {
      this.noiseHit(at, bus, 'highpass', 8000, 0.7, 0.18 * vel, 0.045);
    } else if (inst === 'shaker') {
      this.noiseHit(at, bus, 'bandpass', 6000, 1.5, 0.12 * vel, 0.07);
    } else if (inst === 'bell') {
      // Bright two-tone metal bell (like a gankogui), high note on strong hits.
      const o = c.createOscillator();
      const o2 = c.createOscillator();
      const g = c.createGain();
      const base = vel > 0.6 ? 820 : 620;
      o.frequency.value = base;
      o2.frequency.value = base * 2.76;
      o.type = 'triangle';
      this.env(g, at, 0.22 * vel, 0.22);
      o.connect(g);
      o2.connect(g);
      g.connect(bus);
      o.start(at);
      o2.start(at);
      o.stop(at + 0.25);
      o2.stop(at + 0.25);
    }
  }

  /** Warm, slowly moving pad on the chord of the key. */
  private startPad(key: string, minor: boolean, warmth: number) {
    const c = this.ctx;
    const root = 48 + (NOTE[key] ?? 0); // C3 area
    const notes = [root - 12, root, root + 7, root + (minor ? 15 : 16), root + 12, root + 19];
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500 + (1 - warmth) * 2500;
    filter.Q.value = 0.4;
    const g = c.createGain();
    const t = c.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 2.5);
    filter.connect(g).connect(this.padBus);
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    const oscs: OscillatorNode[] = [lfo];
    notes.forEach((n, i) => {
      for (const det of [-7, 6]) {
        const o = c.createOscillator();
        o.type = i === 0 ? 'sine' : 'sawtooth';
        o.frequency.value = 440 * Math.pow(2, (n - 69) / 12);
        o.detune.value = det;
        const og = c.createGain();
        og.gain.value = i === 0 ? 0.5 : 0.12;
        o.connect(og).connect(filter);
        o.start();
        oscs.push(o);
      }
    });
    return {
      stop(at: number) {
        g.gain.cancelScheduledValues(at);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), at);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 3);
        oscs.forEach((o) => o.stop(at + 3.1));
      },
    };
  }
}

/** Listens to a microphone and reports loudness 100 times a second (for tempo detection). */
export async function micEnergy(deviceId: string | undefined, onFrame: (energy: number) => void) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  // Focus on drums/claps/kick (low end) and attacks (highs); skip the sustained middle.
  const lo = ctx.createBiquadFilter();
  lo.type = 'lowpass';
  lo.frequency.value = 180;
  const an = ctx.createAnalyser();
  an.fftSize = 512;
  src.connect(lo).connect(an);
  const an2 = ctx.createAnalyser();
  an2.fftSize = 512;
  src.connect(an2);
  const buf = new Float32Array(an.fftSize);
  const buf2 = new Float32Array(an2.fftSize);
  const id = setInterval(() => {
    an.getFloatTimeDomainData(buf);
    an2.getFloatTimeDomainData(buf2);
    let e = 0;
    let e2 = 0;
    for (let i = 0; i < buf.length; i++) {
      e += buf[i] * buf[i];
      e2 += buf2[i] * buf2[i];
    }
    onFrame(Math.sqrt(e / buf.length) * 2 + Math.sqrt(e2 / buf2.length));
  }, 10);
  return () => {
    clearInterval(id);
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };
}
