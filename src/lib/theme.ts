export type PaletteName = 'indigo' | 'emerald' | 'rose' | 'amber';

export interface ThemeStyles {
  primaryBg: string;
  primaryHover: string;
  primaryBorder: string;
  primaryText: string;
  primaryLightBg: string;
  primaryLightText: string;
  primaryHeaderBg: string;
  accentRing: string;
  pillText: string;
  badge: string;
}

export const PALETTES: Record<PaletteName, ThemeStyles> = {
  indigo: {
    primaryBg: 'bg-indigo-600',
    primaryHover: 'hover:bg-indigo-700',
    primaryBorder: 'border-indigo-600 border-b-indigo-800',
    primaryText: 'text-indigo-600',
    primaryLightBg: 'bg-indigo-50/60',
    primaryLightText: 'text-indigo-700',
    primaryHeaderBg: 'bg-indigo-900',
    accentRing: 'focus:ring-indigo-500 focus:border-indigo-500',
    pillText: 'text-indigo-600 bg-indigo-50 border-indigo-100',
    badge: 'bg-indigo-500',
  },
  emerald: {
    primaryBg: 'bg-emerald-600',
    primaryHover: 'hover:bg-emerald-700',
    primaryBorder: 'border-emerald-600 border-b-emerald-800',
    primaryText: 'text-emerald-600',
    primaryLightBg: 'bg-emerald-50/60',
    primaryLightText: 'text-emerald-700',
    primaryHeaderBg: 'bg-emerald-950',
    accentRing: 'focus:ring-emerald-500 focus:border-emerald-500',
    pillText: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    badge: 'bg-emerald-500',
  },
  rose: {
    primaryBg: 'bg-rose-600',
    primaryHover: 'hover:bg-rose-700',
    primaryBorder: 'border-rose-600 border-b-rose-800',
    primaryText: 'text-rose-600',
    primaryLightBg: 'bg-rose-50/60',
    primaryLightText: 'text-rose-700',
    primaryHeaderBg: 'bg-rose-950',
    accentRing: 'focus:ring-rose-500 focus:border-rose-500',
    pillText: 'text-rose-600 bg-rose-50 border-rose-100',
    badge: 'bg-rose-500',
  },
  amber: {
    primaryBg: 'bg-amber-600',
    primaryHover: 'hover:bg-amber-700',
    primaryBorder: 'border-amber-600 border-b-amber-800',
    primaryText: 'text-amber-600',
    primaryLightBg: 'bg-amber-50/60',
    primaryLightText: 'text-amber-700',
    primaryHeaderBg: 'bg-amber-950',
    accentRing: 'focus:ring-amber-500 focus:border-amber-500',
    pillText: 'text-amber-600 bg-amber-50 border-amber-100',
    badge: 'bg-amber-500',
  }
};
