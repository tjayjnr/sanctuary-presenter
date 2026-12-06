// Flier and graphics designer: sizes, starter templates and small helpers.
import type { Design, DesignLayer, DesignShape, DesignText } from '../types';
import { uid } from './util';

export const DESIGN_SIZES = [
  { id: 'screen', name: 'Screen 16:9', w: 1920, h: 1080 },
  { id: 'square', name: 'Square post', w: 1080, h: 1080 },
  { id: 'portrait', name: 'Portrait post 4:5', w: 1080, h: 1350 },
  { id: 'story', name: 'Story 9:16', w: 1080, h: 1920 },
  { id: 'a4', name: 'A4 print', w: 2480, h: 3508 },
  { id: 'letter', name: 'US Letter print', w: 2550, h: 3300 },
  { id: 'banner', name: 'Web banner', w: 1500, h: 500 },
] as const;
export type DesignSizeId = (typeof DESIGN_SIZES)[number]['id'];

export function text(p: Partial<DesignText> & { text: string }): DesignText {
  return { id: uid('ly_'), kind: 'text', x: 0, y: 0, w: 800, h: 120, font: 'Montserrat', size: 64, weight: 700, color: '#ffffff', align: 'center', lineHeight: 1.15, ...p };
}
export function shape(p: Partial<DesignShape>): DesignShape {
  return { id: uid('ly_'), kind: 'shape', shape: 'rect', x: 0, y: 0, w: 400, h: 200, fill: '#ffffff', ...p };
}

/** Templates are laid out on a 1080x1350 frame and scaled to whichever size is chosen. */
interface Tpl {
  id: string;
  name: string;
  bg: Design['bg'];
  layers: () => DesignLayer[];
}
const W = 1080;
const H = 1350;
export const DESIGN_TEMPLATES: Tpl[] = [
  {
    id: 'sunday',
    name: 'Sunday service',
    bg: { type: 'gradient', colors: ['#141b3a', '#3a2a6e'], angle: 160 },
    layers: () => [
      text({ text: 'JOIN US THIS', x: 90, y: 260, w: 900, h: 70, size: 44, weight: 600, color: '#f2c14e', spacing: 8 }),
      text({ text: 'Sunday\nService', x: 90, y: 340, w: 900, h: 360, size: 160, weight: 800, font: 'Playfair Display', lineHeight: 1 }),
      shape({ x: 440, y: 740, w: 200, h: 6, fill: '#f2c14e' }),
      text({ text: 'Every Sunday · 10:00 AM', x: 90, y: 800, w: 900, h: 70, size: 46, weight: 600 }),
      text({ text: 'Church address goes here', x: 90, y: 880, w: 900, h: 60, size: 36, weight: 400, color: '#cfd3ff' }),
      text({ text: 'Everyone is welcome', x: 90, y: 1160, w: 900, h: 60, size: 34, weight: 500, italic: true, color: '#f2c14e' }),
    ],
  },
  {
    id: 'youth',
    name: 'Youth night',
    bg: { type: 'gradient', colors: ['#ff3d77', '#7b2ff7'], angle: 135 },
    layers: () => [
      shape({ shape: 'ellipse', x: 640, y: -120, w: 600, h: 600, fill: 'rgba(255,255,255,0.12)' }),
      shape({ shape: 'ellipse', x: -200, y: 950, w: 560, h: 560, fill: 'rgba(0,0,0,0.15)' }),
      text({ text: 'YOUTH', x: 60, y: 300, w: 960, h: 230, size: 220, weight: 900, uppercase: true, lineHeight: 1 }),
      text({ text: 'NIGHT', x: 60, y: 510, w: 960, h: 230, size: 220, weight: 900, color: '#ffe066', lineHeight: 1 }),
      text({ text: 'Games · Worship · Food · Friends', x: 60, y: 790, w: 960, h: 60, size: 40, weight: 600 }),
      shape({ x: 300, y: 900, w: 480, h: 100, radius: 50, fill: '#ffffff' }),
      text({ text: 'FRIDAY 7 PM', x: 300, y: 918, w: 480, h: 64, size: 44, weight: 800, color: '#7b2ff7' }),
    ],
  },
  {
    id: 'conference',
    name: 'Conference',
    bg: { type: 'color', colors: ['#0d0f14'] },
    layers: () => [
      shape({ x: 0, y: 0, w: 1080, h: 14, fill: '#e0b354' }),
      text({ text: 'ANNUAL CONFERENCE 2027', x: 80, y: 140, w: 920, h: 60, size: 34, weight: 600, color: '#e0b354', align: 'left', spacing: 6 }),
      text({ text: 'Rooted\n& Rising', x: 80, y: 230, w: 920, h: 420, size: 170, weight: 700, font: 'Playfair Display', align: 'left', lineHeight: 1 }),
      shape({ x: 80, y: 720, w: 920, h: 2, fill: 'rgba(255,255,255,0.3)' }),
      text({ text: 'Guest speakers\nName One · Name Two', x: 80, y: 760, w: 920, h: 130, size: 40, weight: 500, align: 'left', color: '#d7dae3', lineHeight: 1.4 }),
      text({ text: 'Date · Time · Venue', x: 80, y: 1150, w: 920, h: 60, size: 40, weight: 700, align: 'left' }),
    ],
  },
  {
    id: 'prayer',
    name: 'Prayer night',
    bg: { type: 'gradient', colors: ['#04121f', '#0f3b52'], angle: 180 },
    layers: () => [
      shape({ shape: 'ellipse', x: 340, y: 160, w: 400, h: 400, fill: 'rgba(255,214,140,0.18)' }),
      text({ text: 'Night of', x: 80, y: 600, w: 920, h: 90, size: 70, weight: 400, font: 'Playfair Display', italic: true, color: '#ffd68c' }),
      text({ text: 'PRAYER', x: 80, y: 690, w: 920, h: 180, size: 170, weight: 800, spacing: 12 }),
      text({ text: 'Come as you are. Let us seek God together.', x: 140, y: 900, w: 800, h: 110, size: 38, weight: 400, color: '#bcd3e0', lineHeight: 1.35 }),
      text({ text: 'Wednesday · 7:30 PM', x: 80, y: 1150, w: 920, h: 60, size: 40, weight: 600, color: '#ffd68c' }),
    ],
  },
  {
    id: 'christmas',
    name: 'Christmas',
    bg: { type: 'gradient', colors: ['#5a0f16', '#1d0507'], angle: 180 },
    layers: () => [
      shape({ shape: 'rect', x: 60, y: 60, w: 960, h: 1230, fill: 'transparent', stroke: '#d9b25f', strokeWidth: 4 }),
      text({ text: 'Christmas', x: 80, y: 330, w: 920, h: 220, size: 190, weight: 700, font: 'Playfair Display', italic: true, color: '#f4d58d' }),
      text({ text: 'CAROL SERVICE', x: 80, y: 560, w: 920, h: 80, size: 60, weight: 700, spacing: 10 }),
      text({ text: 'Candles · Carols · Celebration', x: 80, y: 700, w: 920, h: 60, size: 38, weight: 400, color: '#f0d9b5' }),
      text({ text: 'December 24 · 6:00 PM', x: 80, y: 1050, w: 920, h: 70, size: 48, weight: 700, color: '#f4d58d' }),
    ],
  },
  {
    id: 'baptism',
    name: 'Baptism Sunday',
    bg: { type: 'gradient', colors: ['#e8f6ff', '#9fd3f5'], angle: 180 },
    layers: () => [
      shape({ shape: 'ellipse', x: -240, y: 980, w: 1560, h: 700, fill: 'rgba(30,120,190,0.25)' }),
      text({ text: 'Baptism', x: 80, y: 300, w: 920, h: 200, size: 180, weight: 700, font: 'Playfair Display', color: '#0e3a5c' }),
      text({ text: 'SUNDAY', x: 80, y: 500, w: 920, h: 90, size: 70, weight: 800, color: '#1e78be', spacing: 16 }),
      text({ text: 'Celebrate new life with us', x: 80, y: 640, w: 920, h: 60, size: 40, weight: 500, color: '#244a66' }),
      text({ text: 'Sign up at the welcome desk', x: 80, y: 1160, w: 920, h: 60, size: 38, weight: 700, color: '#0e3a5c' }),
    ],
  },
  {
    id: 'blank',
    name: 'Blank',
    bg: { type: 'color', colors: ['#1b1d24'] },
    layers: () => [text({ text: 'Your heading', x: 90, y: 560, w: 900, h: 160, size: 110, weight: 800 })],
  },
];

/** Scale a template laid out on 1080x1350 into another frame, keeping text proportional. */
function fit(layers: DesignLayer[], w: number, h: number): DesignLayer[] {
  const s = Math.min(w / W, h / H);
  const ox = (w - W * s) / 2;
  const oy = (h - H * s) / 2;
  return layers.map((l) => {
    const n = { ...l, x: Math.round(ox + l.x * s), y: Math.round(oy + l.y * s), w: Math.round(l.w * s), h: Math.round(l.h * s) };
    if (n.kind === 'text') n.size = Math.round(n.size * s);
    if (n.kind === 'shape' && n.radius) n.radius = Math.round(n.radius * s);
    return n;
  });
}

export function newDesign(tplId: string, sizeId: DesignSizeId): Design {
  const t = DESIGN_TEMPLATES.find((x) => x.id === tplId) ?? DESIGN_TEMPLATES[0];
  const size = DESIGN_SIZES.find((x) => x.id === sizeId) ?? DESIGN_SIZES[2];
  return { id: uid('des_'), name: t.id === 'blank' ? 'Untitled design' : t.name, w: size.w, h: size.h, bg: structuredClone(t.bg), layers: fit(t.layers(), size.w, size.h), updated: Date.now() };
}

/** Copy of a design at another size, with everything scaled to fit. */
export function resizeDesign(d: Design, w: number, h: number): Design {
  const s = Math.min(w / d.w, h / d.h);
  const ox = (w - d.w * s) / 2;
  const oy = (h - d.h * s) / 2;
  const layers = d.layers.map((l) => {
    const n = { ...l, x: Math.round(ox + l.x * s), y: Math.round(oy + l.y * s), w: Math.round(l.w * s), h: Math.round(l.h * s) };
    if (n.kind === 'text') n.size = Math.round(n.size * s);
    return n;
  });
  return { ...d, w, h, layers };
}

export function bgCss(bg: Design['bg'], mediaUrl?: string): React.CSSProperties {
  if (bg.type === 'image' && mediaUrl) return { backgroundImage: `url("${mediaUrl}")`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundColor: bg.colors[0] ?? '#000' };
  if (bg.type === 'gradient') return { background: `linear-gradient(${bg.angle ?? 180}deg, ${bg.colors[0] ?? '#000'}, ${bg.colors[1] ?? bg.colors[0] ?? '#333'})` };
  return { background: bg.colors[0] ?? '#000' };
}

/** Keep a box inside sensible bounds while dragging. */
export function clampBox(x: number, y: number, w: number, h: number, W2: number, H2: number) {
  const mw = Math.max(10, w);
  const mh = Math.max(10, h);
  return { x: Math.round(Math.min(Math.max(x, -mw + 20), W2 - 20)), y: Math.round(Math.min(Math.max(y, -mh + 20), H2 - 20)), w: Math.round(mw), h: Math.round(mh) };
}
