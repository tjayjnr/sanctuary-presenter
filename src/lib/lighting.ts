// Stage lighting: fixtures, scenes, and turning a scene into 512 DMX channel values.
import type { Fixture, LightLevel, LightScene, Lighting, ServiceItem } from '../types';
import { uid } from './util';

export const FIXTURE_KINDS: { id: Fixture['kind']; name: string; channels: number }[] = [
  { id: 'dimmer', name: 'Dimmer (1 channel)', channels: 1 },
  { id: 'rgb', name: 'RGB (3 channels)', channels: 3 },
  { id: 'rgbw', name: 'RGBW (4 channels)', channels: 4 },
  { id: 'drgb', name: 'Dimmer + RGB (4 channels)', channels: 4 },
  { id: 'rgbd', name: 'RGB + Dimmer (4 channels)', channels: 4 },
];

const lvl = (intensity: number, color: string): LightLevel => ({ intensity, color });

export function defaultScenes(): LightScene[] {
  return [
    { id: 'sc_welcome', name: 'Welcome', all: lvl(85, '#fff2dc'), levels: {} },
    { id: 'sc_worship', name: 'Worship', all: lvl(55, '#3a5bff'), levels: {} },
    { id: 'sc_worship_warm', name: 'Worship (warm)', all: lvl(50, '#ff8a3d'), levels: {} },
    { id: 'sc_preach', name: 'Preaching', all: lvl(90, '#fff4e6'), levels: {} },
    { id: 'sc_prayer', name: 'Prayer', all: lvl(25, '#7b3fe4'), levels: {} },
    { id: 'sc_video', name: 'Video / dim', all: lvl(12, '#2a2f6b'), levels: {} },
    { id: 'sc_full', name: 'House lights full', all: lvl(100, '#ffffff'), levels: {} },
    { id: 'sc_black', name: 'Blackout', all: lvl(0, '#000000'), levels: {} },
  ];
}

export function defaultLighting(): Lighting {
  return {
    on: false,
    protocol: 'artnet',
    host: '255.255.255.255',
    universe: 0,
    fixtures: [
      { id: uid('fx_'), name: 'Front wash', address: 1, kind: 'dimmer' },
      { id: uid('fx_'), name: 'Stage LED left', address: 2, kind: 'drgb' },
      { id: uid('fx_'), name: 'Stage LED right', address: 6, kind: 'drgb' },
    ],
    scenes: defaultScenes(),
    fade: 2,
    master: 100,
    follow: false,
    songScene: 'sc_worship',
    scriptureScene: 'sc_preach',
    mediaScene: 'sc_video',
  };
}

function rgb(hex: string): [number, number, number] {
  const h = (hex || '#000000').replace('#', '');
  const n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h.padEnd(6, '0'), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** 512 channel values (0-255) for a scene. */
export function sceneFrame(scene: LightScene, fixtures: Fixture[], master = 100): number[] {
  const out = new Array(512).fill(0);
  const m = Math.max(0, Math.min(100, master)) / 100;
  for (const f of fixtures) {
    const l = scene.levels[f.id] ?? scene.all;
    const i = (Math.max(0, Math.min(100, l.intensity)) / 100) * m;
    const [r, g, b] = rgb(l.color);
    const at = f.address - 1;
    const put = (k: number, v: number) => at + k >= 0 && at + k < 512 && (out[at + k] = Math.round(Math.max(0, Math.min(255, v))));
    switch (f.kind) {
      case 'dimmer':
        put(0, 255 * i);
        break;
      case 'rgb':
        put(0, r * i), put(1, g * i), put(2, b * i);
        break;
      case 'rgbw': {
        // Use the white channel for the shared part of the colour (softer whites).
        const w = Math.min(r, g, b);
        put(0, (r - w) * i), put(1, (g - w) * i), put(2, (b - w) * i), put(3, w * i);
        break;
      }
      case 'drgb':
        put(0, 255 * i), put(1, r), put(2, g), put(3, b);
        break;
      case 'rgbd':
        put(0, r), put(1, g), put(2, b), put(3, 255 * i);
        break;
    }
  }
  return out;
}

/** Which scene an item should bring up when it goes live (null = leave the lights alone). */
export function sceneForItem(item: ServiceItem, l: Lighting): string | null {
  if (item.light) return item.light;
  if (!l.follow) return null;
  if (item.type === 'song') return l.songScene || null;
  if (item.type === 'scripture') return l.scriptureScene || null;
  if (item.type === 'media' || item.type === 'deck') return l.mediaScene || null;
  return null;
}

/** Fixtures that overlap other fixtures' channels. */
export function overlaps(fixtures: Fixture[]): string[] {
  const used = new Map<number, string>();
  const bad = new Set<string>();
  for (const f of fixtures) {
    const n = FIXTURE_KINDS.find((k) => k.id === f.kind)?.channels ?? 1;
    for (let c = f.address; c < f.address + n; c++) {
      const o = used.get(c);
      if (o && o !== f.id) bad.add(f.id).add(o);
      used.set(c, f.id);
    }
  }
  return [...bad];
}

declare global {
  interface Window {
    spDmx?: {
      config(c: { on: boolean; protocol: string; host: string; universe: number }): Promise<unknown>;
      frame(values: number[], fadeMs: number): Promise<unknown>;
      status(): Promise<{ on: boolean; sent: number; error: string }>;
    };
  }
}
