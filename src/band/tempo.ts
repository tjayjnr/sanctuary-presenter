// Tempo detection from an onset-strength envelope (sampled at a fixed rate), by autocorrelation.

/** Turn a loudness series into an onset envelope: positive changes only, mean removed. */
export function onsetEnvelope(energy: number[]): number[] {
  const out: number[] = new Array(energy.length).fill(0);
  for (let i = 1; i < energy.length; i++) out[i] = Math.max(0, energy[i] - energy[i - 1]);
  const mean = out.reduce((a, b) => a + b, 0) / (out.length || 1);
  return out.map((v) => v - mean);
}

/**
 * Estimate beats per minute from an onset envelope sampled `rate` times per second.
 * Returns the tempo and a confidence from 0 to 1, or null when there is no clear beat.
 */
export function estimateTempo(env: number[], rate: number, min = 60, max = 180): { bpm: number; confidence: number } | null {
  const n = env.length;
  if (n < rate * 3) return null;
  const minLag = Math.floor((60 / max) * rate);
  const maxLag = Math.min(n - 1, Math.ceil((60 / min) * rate));
  let zero = 0;
  for (let i = 0; i < n; i++) zero += env[i] * env[i];
  if (zero <= 1e-12) return null;
  const ac = (lag: number) => {
    let s = 0;
    for (let i = lag; i < n; i++) s += env[i] * env[i - lag];
    return s / (n - lag);
  };
  const scores: number[] = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    // Real beats repeat (the double lag lines up too) and are subdivided (half the lag lines up).
    // A lag of one and a half beats has a strong double but a bad half, so this scores it down.
    const dbl = lag * 2 < n ? ac(lag * 2) : 0;
    scores[lag] = ac(lag) + 0.5 * dbl + 0.5 * ac(Math.round(lag / 2));
  }
  let best = minLag;
  for (let lag = minLag; lag <= maxLag; lag++) if (scores[lag] > scores[best]) best = lag;
  if (scores[best] <= 0) return null;
  // Parabolic interpolation around the peak for sub-sample accuracy.
  let lag = best;
  const a = scores[best - 1];
  const c = scores[best + 1];
  if (a !== undefined && c !== undefined) {
    const d = a - 2 * scores[best] + c;
    if (d !== 0) lag = best + (0.5 * (a - c)) / d;
  }
  let bpm = (60 * rate) / lag;
  // Prefer the musical middle range.
  while (bpm < 70) bpm *= 2;
  while (bpm > 165) bpm /= 2;
  const confidence = Math.max(0, Math.min(1, scores[best] / (zero / n) / 1.5));
  return { bpm: Math.round(bpm * 10) / 10, confidence };
}

/** Tap tempo: average interval of recent taps (ignores a pause longer than 2 seconds). */
export function tapTempo(times: number[]): number | null {
  const recent: number[] = [];
  for (let i = times.length - 1; i > 0 && recent.length < 6; i--) {
    const d = times[i] - times[i - 1];
    if (d > 2000) break;
    recent.push(d);
  }
  if (recent.length < 2) return null;
  const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
  return Math.round(60000 / avg);
}

/** Median of numbers. */
export function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
