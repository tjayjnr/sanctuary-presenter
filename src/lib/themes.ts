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
  // Motion backgrounds added in 0.3
  t('th_embers', 'Rising Embers (motion)', { type: 'motion', motion: 'embers', colors: ['#120604', '#ff7a2f', '#ffd27a'] }, { category: 'lyrics' }),
  t('th_flow', 'Colour Flow (motion)', { type: 'motion', motion: 'flow', colors: ['#2b0f54', '#0f6fb3', '#c2185b'] }, { category: 'lyrics' }),
  t('th_clouds', 'Soft Clouds (motion)', { type: 'motion', motion: 'clouds', colors: ['#3d5f8f', '#b7cbe6', '#ffffff'] }, { category: 'any', font: { color: '#ffffff' } as Theme['font'] }),
  t('th_ribbons', 'Silk Ribbons (motion)', { type: 'motion', motion: 'ribbons', colors: ['#07061a', '#7b4dff', '#ff5fa2'] }, { category: 'lyrics', font: { family: 'Inter', weight: 700 } as Theme['font'] }),
  t('th_snow', 'Gentle Snow (motion)', { type: 'motion', motion: 'snow', colors: ['#0a1a2e', '#24476e', '#ffffff'] }, { category: 'any', font: { family: 'Lora', weight: 600 } as Theme['font'] }),
  t('th_grid', 'Neon Grid (motion)', { type: 'motion', motion: 'grid', colors: ['#06021a', '#ff3fa4', '#38e1ff'] }, {
    category: 'lyrics',
    font: { family: 'Oswald', weight: 600, size: 110, uppercase: true, letterSpacing: 1 } as Theme['font'],
  }),
  t('th_leaks', 'Golden Light Leaks (motion)', { type: 'motion', motion: 'leaks', colors: ['#100904', '#ff9d2e', '#ff4f6d'] }, { category: 'any' }),
  t('th_cross', 'The Cross (motion)', { type: 'motion', motion: 'cross', colors: ['#05060c', '#f3c766', '#fff6dc'] }, {
    category: 'any',
    font: { family: 'Playfair Display', weight: 600 } as Theme['font'],
  }),
  t('th_worship_night', 'Worship Night (motion)', { type: 'motion', motion: 'bokeh', colors: ['#05030f', '#5b3cc4', '#2bd1ff'] }, { category: 'lyrics', font: { family: 'Inter', weight: 800, uppercase: true, letterSpacing: 1 } as Theme['font'] }),
  t('th_sunrise', 'Sunrise (motion)', { type: 'motion', motion: 'flow', colors: ['#2a0b2e', '#ff6a3d', '#ffc24b'] }, { category: 'any' }),
  t('th_deep_sea', 'Deep Sea (motion)', { type: 'motion', motion: 'aurora', colors: ['#010b14', '#00796b', '#26c6da'] }, { category: 'any' }),
  t('th_christmas', 'Christmas (motion)', { type: 'motion', motion: 'snow', colors: ['#3a0710', '#7d1022', '#ffe9a8'] }, { category: 'any', font: { family: 'Playfair Display', weight: 700 } as Theme['font'], ref: { color: '#ffe08a' } as Theme['ref'] }),
  t('th_easter', 'Easter Morning (motion)', { type: 'motion', motion: 'rays', colors: ['#3b2a4f', '#ffd38a', '#fff8e6'] }, { category: 'any', font: { family: 'Lora', weight: 700 } as Theme['font'] }),
  // Kids church
  t('th_kids_sunny', 'Kids: Sunny Day (motion)', { type: 'motion', motion: 'clouds', colors: ['#2aa7ff', '#7fd3ff', '#fff6b0'] }, { category: 'any', font: { family: 'Bebas Neue', weight: 400, size: 110, color: '#ffffff', uppercase: true, letterSpacing: 2 } as Theme['font'], box: { enabled: true, color: '#ff6b3d', opacity: 0.85, radius: 40 } }),
  t('th_kids_space', 'Kids: Space Adventure (motion)', { type: 'motion', motion: 'stars', colors: ['#0b0630', '#3b1d8f', '#ff4fd8'] }, { category: 'any', font: { family: 'Montserrat', weight: 800, size: 92, color: '#fff36b' } as Theme['font'] }),
  t('th_kids_jungle', 'Kids: Jungle (motion)', { type: 'motion', motion: 'leaks', colors: ['#0d3b1e', '#2fa84f', '#ffe14d'] }, { category: 'any', font: { family: 'Bebas Neue', weight: 400, size: 112, color: '#ffffff', letterSpacing: 2 } as Theme['font'], box: { enabled: true, color: '#0d3b1e', opacity: 0.55, radius: 36 } }),
  t('th_kids_ocean', 'Kids: Under the Sea (motion)', { type: 'motion', motion: 'waves', colors: ['#003a66', '#00a3c4', '#7ef0ff'] }, { category: 'any', font: { family: 'Montserrat', weight: 800, size: 90, color: '#ffffff' } as Theme['font'] }),
  t('th_kids_party', 'Kids: Party (motion)', { type: 'motion', motion: 'bokeh', colors: ['#ff2e7e', '#ffb800', '#00d1ff'] }, { category: 'any', font: { family: 'Bebas Neue', weight: 400, size: 118, color: '#ffffff', letterSpacing: 3 } as Theme['font'], box: { enabled: true, color: '#1b0b3a', opacity: 0.6, radius: 40 } }),
  // Still backgrounds added in 0.3
  t('th_scripture_slate', 'Scripture Slate', { type: 'gradient', colors: ['#111418', '#1e252e', '#0b0d10'], angle: 170 }, {
    category: 'scripture',
    font: { family: 'Lora', weight: 500, size: 86, lineHeight: 1.38 } as Theme['font'],
    align: 'left',
    ref: { size: 40, color: '#8fb8ff', position: 'top', uppercase: true },
  }),
  t('th_scripture_card', 'Scripture Card', { type: 'gradient', colors: ['#1a2238', '#2c3e66', '#1a2238'], angle: 135 }, {
    category: 'scripture',
    font: { family: 'Playfair Display', weight: 500, size: 80, lineHeight: 1.35 } as Theme['font'],
    box: { enabled: true, color: '#000000', opacity: 0.38, radius: 28 },
    ref: { size: 40, color: '#ffd98a', position: 'below', uppercase: true },
  }),
  t('th_clean_white', 'Clean White', { type: 'color', color: '#f7f7f5' }, {
    category: 'any',
    shadow: false,
    font: { family: 'Inter', weight: 700, color: '#15171c' } as Theme['font'],
    ref: { color: '#9a6b12' } as Theme['ref'],
  }),
  t('th_sunset', 'Sunset', { type: 'gradient', colors: ['#2b1055', '#d53369', '#fbb03b'], angle: 160 }, { category: 'any' }),
  t('th_teal', 'Teal and Navy', { type: 'gradient', colors: ['#04202b', '#0b4f60', '#04202b'], angle: 140 }, { category: 'any' }),
  t('th_rose', 'Rose Gold', { type: 'gradient', colors: ['#2a1016', '#7a3b46', '#d6a38a'], angle: 150 }, { category: 'any', font: { family: 'Playfair Display', weight: 600 } as Theme['font'] }),
  t('th_announce', 'Announcement Bold', { type: 'gradient', colors: ['#0d1b3d', '#1f4fd1', '#0d1b3d'], angle: 120 }, {
    category: 'any',
    font: { family: 'Montserrat', weight: 800, size: 110, lineHeight: 1.15 } as Theme['font'],
  }),
  t('th_lower_light', 'Lower Third Light', { type: 'color', color: '#00ff00' }, {
    category: 'any',
    layout: 'lowerThird',
    valign: 'bottom',
    padding: 60,
    font: { family: 'Inter', weight: 700, size: 54, lineHeight: 1.2, color: '#14161c' } as Theme['font'],
    shadow: false,
    box: { enabled: true, color: '#ffffff', opacity: 0.92, radius: 14 },
    ref: { size: 34, color: '#1f5fcf', position: 'below', uppercase: true },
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
