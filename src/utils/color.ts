import { ThemePalette } from '../types';

export const DEFAULT_PALETTE: ThemePalette = {
  primary: '#E6A95C',
  secondary: '#6EB5A6',
  background: '#0D0F12',
};

export const PRIMARY_PRESETS = [
  { name: '琥珀金', hex: '#E6A95C' },
  { name: '海霧藍', hex: '#6FA8DC' },
  { name: '珊瑚紅', hex: '#E07A6B' },
  { name: '鼠尾草', hex: '#88B88A' },
  { name: '薰衣紫', hex: '#A594E6' },
  { name: '暖杏橙', hex: '#E8925A' },
];

export const SECONDARY_PRESETS = [
  { name: '青磁綠', hex: '#6EB5A6' },
  { name: '霧玫瑰', hex: '#C98A9E' },
  { name: '冰川藍', hex: '#7FB7BE' },
  { name: '橄欖金', hex: '#B5B26E' },
  { name: '石板藍', hex: '#8A9CC9' },
  { name: '陶土色', hex: '#C99679' },
];

export const BACKGROUND_PRESETS = [
  { name: '曜石黑', hex: '#0D0F12' },
  { name: '純粹黑', hex: '#07080A' },
  { name: '深夜藍', hex: '#0C121B' },
  { name: '松針墨', hex: '#0D1412' },
  { name: '煙燻紫', hex: '#120F17' },
  { name: '暖灰炭', hex: '#141210' },
];

export function isValidHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeHex(value: string, fallback: string): string {
  let clean = value.trim();
  if (!clean.startsWith('#')) clean = `#${clean}`;
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback.toUpperCase();
}

export function hexToRgb(hex: string): [number, number, number] {
  const safe = normalizeHex(hex, '#0D0F12').slice(1);
  return [
    parseInt(safe.slice(0, 2), 16),
    parseInt(safe.slice(2, 4), 16),
    parseInt(safe.slice(4, 6), 16),
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const [r0, g0, b0] = hexToRgb(hex);
  const r = r0 / 255;
  const g = g0 / 255;
  const b = b0 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, s)) / 100;
  const ll = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;

  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastingInk(hex: string): string {
  const lum = getRelativeLuminance(hex);
  return lum > 0.36 ? '#111316' : '#F6F7F9';
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyThemePalette(palette: ThemePalette): void {
  const root = document.documentElement;
  const bg = normalizeHex(palette.background, DEFAULT_PALETTE.background);
  const primary = normalizeHex(palette.primary, DEFAULT_PALETTE.primary);
  const secondary = normalizeHex(palette.secondary, DEFAULT_PALETTE.secondary);

  const bgHsl = hexToHsl(bg);
  const isLightBg = getRelativeLuminance(bg) > 0.45;

  const surface = isLightBg
    ? hslToHex(bgHsl.h, Math.min(bgHsl.s, 18), Math.max(0, bgHsl.l - 4))
    : hslToHex(bgHsl.h, Math.min(bgHsl.s, 22), Math.min(26, bgHsl.l + 4));

  const surface2 = isLightBg
    ? hslToHex(bgHsl.h, Math.min(bgHsl.s, 18), Math.max(0, bgHsl.l - 8))
    : hslToHex(bgHsl.h, Math.min(bgHsl.s, 22), Math.min(32, bgHsl.l + 8));

  const sheet = isLightBg
    ? hslToHex(bgHsl.h, Math.min(bgHsl.s, 18), Math.max(0, bgHsl.l - 2))
    : hslToHex(bgHsl.h, Math.min(bgHsl.s, 20), Math.min(22, bgHsl.l + 2.5));

  root.style.setProperty('--bg-canvas', bg);
  root.style.setProperty('--bg-surface', surface);
  root.style.setProperty('--bg-surface-2', surface2);
  root.style.setProperty('--bg-sheet', sheet);
  root.style.setProperty('--accent-primary', primary);
  root.style.setProperty('--accent-primary-ink', getContrastingInk(primary));
  root.style.setProperty('--accent-primary-soft', hexToRgba(primary, isLightBg ? 0.16 : 0.15));
  root.style.setProperty('--accent-secondary', secondary);
  root.style.setProperty('--accent-secondary-ink', getContrastingInk(secondary));
  root.style.setProperty('--accent-secondary-soft', hexToRgba(secondary, isLightBg ? 0.16 : 0.15));

  if (isLightBg) {
    root.style.setProperty('--border-subtle', 'rgba(15, 23, 42, 0.10)');
    root.style.setProperty('--border-strong', 'rgba(15, 23, 42, 0.18)');
    root.style.setProperty('--text-primary', '#111418');
    root.style.setProperty('--text-secondary', '#4B5563');
    root.style.setProperty('--text-muted', '#6B7280');
    root.style.colorScheme = 'light';
  } else {
    root.style.setProperty('--border-subtle', 'rgba(255, 255, 255, 0.085)');
    root.style.setProperty('--border-strong', 'rgba(255, 255, 255, 0.16)');
    root.style.setProperty('--text-primary', '#F2F4F7');
    root.style.setProperty('--text-secondary', '#9AA4B2');
    root.style.setProperty('--text-muted', '#737D8C');
    root.style.colorScheme = 'dark';
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', bg);
  }
}
