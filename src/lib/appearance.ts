// Operator-window colour themes, like an editor's Dark / Light / System modes.
import { useEffect } from 'react';

export interface UiTheme {
  id: string;
  name: string;
  /** Swatch colours for the picker: sidebar, canvas, panel, accent. */
  swatch: [string, string, string, string];
}

export const UI_THEMES: UiTheme[] = [
  { id: 'system', name: 'System (follow Windows)', swatch: ['#13161d', '#f4f5f8', '#ffffff', '#7c6cf2'] },
  { id: 'dark', name: 'Dark', swatch: ['#13161d', '#0d0f14', '#1a1e27', '#7c6cf2'] },
  { id: 'light', name: 'Light', swatch: ['#ffffff', '#f4f5f8', '#f0f1f5', '#5b4be0'] },
  { id: 'midnight', name: 'Midnight (pure black)', swatch: ['#060709', '#000000', '#0d0f12', '#7c6cf2'] },
  { id: 'ocean', name: 'Ocean Blue', swatch: ['#0e1a2b', '#0a1320', '#132337', '#2f9bff'] },
  { id: 'forest', name: 'Forest Green', swatch: ['#101914', '#0b120e', '#15211a', '#2fbf71'] },
  { id: 'warm', name: 'Warm Sepia', swatch: ['#1b1611', '#15110d', '#231c16', '#e08a3c'] },
  { id: 'hc-dark', name: 'High Contrast Dark', swatch: ['#000000', '#000000', '#141414', '#1aebff'] },
  { id: 'hc-light', name: 'High Contrast Light', swatch: ['#ffffff', '#ffffff', '#ececec', '#0f4a85'] },
];

export const ACCENTS: { id: string; name: string; color: string; hover: string }[] = [
  { id: '', name: 'Theme default', color: '', hover: '' },
  { id: 'purple', name: 'Purple', color: '#7c6cf2', hover: '#9d90ff' },
  { id: 'blue', name: 'Blue', color: '#2f80ed', hover: '#5598f2' },
  { id: 'teal', name: 'Teal', color: '#14a3a3', hover: '#2bbdbd' },
  { id: 'green', name: 'Green', color: '#25a55f', hover: '#3cc177' },
  { id: 'gold', name: 'Gold', color: '#d4961f', hover: '#e6ad3f' },
  { id: 'orange', name: 'Orange', color: '#e0702c', hover: '#ee8a4c' },
  { id: 'rose', name: 'Rose', color: '#e0457b', hover: '#ee6a97' },
];

function resolve(theme: string) {
  if (theme !== 'system') return theme;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/** Applies the chosen theme to the page, and follows the Windows setting live when on "System". */
export function useAppearance(theme: string, accent: string) {
  useEffect(() => {
    const apply = () => (document.documentElement.dataset.ui = resolve(theme || 'system'));
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => {
    const a = ACCENTS.find((x) => x.id === accent);
    const st = document.documentElement.style;
    if (a && a.color) {
      st.setProperty('--accent', a.color);
      st.setProperty('--accent2', a.hover);
      st.setProperty('--focus', a.color + '33');
    } else {
      st.removeProperty('--accent');
      st.removeProperty('--accent2');
      st.removeProperty('--focus');
    }
  }, [accent]);
}
