import { useCallback, useEffect, useState } from 'react';

// Panel sizes in the control window. Remembered on this computer; double-click a divider to reset it.
export interface PanelSizes {
  left: number;
  right: number;
  bin: number;
}
const KEY = 'sanctuary-layout';
export const DEFAULT_SIZES: PanelSizes = { left: 340, right: 420, bin: 140 };
const LIMITS: Record<keyof PanelSizes, [number, number]> = { left: [220, 620], right: [280, 760], bin: [70, 420] };

const listeners = new Set<() => void>();
function read(): PanelSizes {
  try {
    return { ...DEFAULT_SIZES, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULT_SIZES };
  }
}
export function resetLayout() {
  localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

export function usePanelSizes() {
  const [sizes, setSizes] = useState(read);
  useEffect(() => {
    const l = () => setSizes(read());
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  const set = useCallback((k: keyof PanelSizes, v: number) => {
    setSizes((s) => {
      const [lo, hi] = LIMITS[k];
      const n = { ...s, [k]: Math.round(Math.min(hi, Math.max(lo, v))) };
      localStorage.setItem(KEY, JSON.stringify(n));
      return n;
    });
  }, []);
  return { sizes, set };
}

/** Starts a drag on a divider. sign = +1 when dragging right/down makes the panel bigger. */
export function startDrag(e: React.PointerEvent, axis: 'x' | 'y', start: number, sign: 1 | -1, apply: (v: number) => void) {
  e.preventDefault();
  const origin = axis === 'x' ? e.clientX : e.clientY;
  const move = (ev: PointerEvent) => apply(start + sign * ((axis === 'x' ? ev.clientX : ev.clientY) - origin));
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    document.body.classList.remove('resizing', 'resizing-y');
  };
  document.body.classList.add(axis === 'x' ? 'resizing' : 'resizing-y');
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}
