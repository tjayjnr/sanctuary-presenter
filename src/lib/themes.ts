import type { Theme } from '../types';

export const FONTS = [
  'Montserrat',
  'Inter',
  'Playfair Display',
  'Lora',
  'Oswald',
  'Bebas Neue',
  'Georgia',
  'Arial',
  'Segoe UI',
  'Times New Roman',
];

const base: Omit<Theme, 'id' | 'name' | 'bg'> = {
  category: 'any',
  font: { family: 'Montserrat', weight: 700, size: 96, color: '#ffffff', lineHeight: 1.25, letterSpacing: 0, uppercase: false, italic: false },
  align: 'center',
  valign: 'middle',
  padding: 110,
  shadow: true,
  outline: 0,
  box: { enabled: false, color: '#000000', opacity: 0.5, radius: 16 },
  ref: { size: 44, color: '#f5d78e', position: 'below', uppercase: true },
  layout: 'full',
};

const bg = (p: Partial<Theme['bg']>): Theme['bg'] => ({ type: 'color', color: '#000000', colors: ['#000000', '#000000', '#000000'], angle: 135, overlay: 0, blur: 0, ...p });

function t(id: string, name: string, b: Partial<Theme['bg']>, over: Partial<Theme> = {}): Theme {
  return { ...base, ...over, id, name, builtIn: true, bg: bg(b), font: { ...base.font, ...(over.font ?? {}) }, ref: { ...base.ref, ...(over.ref ?? {}) }, box: { ...base.box, ...(over.box ?? {}) } };
}

export const BUILTIN_THEMES: Theme[] = [
  t('th_glory', 'Glory (motion)', { type: 'motion', motion: 'aurora', colors: ['#1b1150', '#6b2fb3', '#e0a43b'] }, { category: 'lyrics' }),
  t('th_ocean', 'Living Water (motion)', { type: 'motion', motion: 'waves', colors: ['#03132b', '#0b5c8a', '#3fc1c9'] }, { category: 'lyrics' }),
  t('th_bokeh', 'Candlelight (motion)', { type: 'motion', motion: 'bokeh', colors: ['#120a05', '#e8a33d', '#ff6b3d'] }, { category: 'lyrics', font: { family: 'Lora', weight: 600, italic: false } as Theme['font'] }),
  t('th_stars', 'Starry Night (motion)', { type: 'motion', motion: 'stars', colors: ['#02030a', '#141a3c', '#9fb4ff'] }, { category: 'any' }),
  t('th_rays', 'Heaven Rays (motion)', { type: 'motion', motion: 'rays', colors: ['#2a1a05', '#f2c14e', '#fff3d1'] }, { category: 'any', font: { color: '#ffffff' } as Theme['font'] }),
  t('th_scripture_gold', 'Scripture Gold', { type: 'gradient', colors: ['#0f0c08', '#2b2013', '#0f0c08'], angle: 160 }, {
    category: 'scripture',
    font: { family: 'Playfair Display', weight: 600, size: 92, lineHeight: 1.3 } as Theme['font'],
    align: 'center',
    ref: { size: 46, color: '#d9b45a', position: 'below', uppercase: true },
  }),
  t('th_scripture_paper', 'Parchment', { type: 'gradient', colors: ['#f6efe1', '#e9dcc0', '#d8c59c'], angle: 180 }, {
    category: 'scripture',
    font: { family: 'Lora', weight: 500, size: 88, color: '#2d2416', lineHeight: 1.35 } as Theme['font'],
    shadow: false,
    align: 'left',
    ref: { size: 42, color: '#8a5a1c', position: 'top', uppercase: true },
  }),
  t('th_midnight', 'Midnight Blue', { type: 'gradient', colors: ['#050a1f', '#13245c', '#050a1f'], angle: 135 }, { category: 'any' }),
  t('th_royal', 'Royal Purple', { type: 'gradient', colors: ['#1a0533', '#4b1678', '#1a0533'], angle: 145 }, { category: 'any' }),
  t('th_forest', 'Forest', { type: 'gradient', colors: ['#06140d', '#1d4a33', '#06140d'], angle: 150 }, { category: 'any' }),
  t('th_bold', 'Bold Modern', { type: 'gradient', colors: ['#0a0a0a', '#1f1f1f', '#0a0a0a'], angle: 180 }, {
    category: 'lyrics',
    font: { family: 'Bebas Neue', weight: 400, size: 130, uppercase: true, letterSpacing: 2, lineHeight: 1.05 } as Theme['font'],
  }),
  t('th_black', 'Plain Black', { type: 'color', color: '#000000' }, { category: 'any', shadow: false }),
  t('th_lower', 'Livestream Lower Third', { type: 'color', color: '#00ff00' }, {
    category: 'any',
    layout: 'lowerThird',
    valign: 'bottom',
    padding: 60,
    font: { family: 'Inter', weight: 600, size: 54, lineHeight: 1.2 } as Theme['font'],
    shadow: false,
    box: { enabled: true, color: '#0b0d14', opacity: 0.85, radius: 18 },
    ref: { size: 34, color: '#f5d78e', position: 'below', uppercase: true },
  }),
];

export function resolveTheme(id: string | undefined, custom: Theme[], fallback: string): Theme {
  return (
    custom.find((x) => x.id === id) ??
    BUILTIN_THEMES.find((x) => x.id === id) ??
    custom.find((x) => x.id === fallback) ??
    BUILTIN_THEMES.find((x) => x.id === fallback) ??
    BUILTIN_THEMES[0]
  );
}

export function allThemes(custom: Theme[]) {
  return [...custom, ...BUILTIN_THEMES];
}
