import React, { createContext, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

export type ThemeMode = 'auto' | 'light' | 'dark';

export interface ThemePalette {
  mode: 'light' | 'dark';
  canvas: string;
  surface: string;
  elevated: string;
  navActive: string;
  border: string;
  borderStrong: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  ctaBg: string;
  ctaHover: string;
  ctaFg: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  accentInk: string;
  successBg: string;
  successBorder: string;
  successText: string;
  dangerBg: string;
  dangerBorder: string;
  dangerText: string;
  warnBg: string;
  warnBorder: string;
  warnText: string;
  infoBg: string;
  infoBorder: string;
  infoText: string;
}

export const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  canvas: '#F4F6FA',
  surface: '#FFFFFF',
  elevated: '#EDF1F7',
  navActive: '#E0E7FF',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  ink: '#0F172A',
  inkSecondary: '#475569',
  inkMuted: '#64748B',
  ctaBg: '#4F39F6',
  ctaHover: '#432DD7',
  ctaFg: '#FFFFFF',
  accent: '#4F39F6',
  accentSoft: '#EEF2FF',
  accentBorder: '#C7D2FE',
  accentInk: '#3730A3',
  successBg: 'rgba(16, 185, 129, 0.12)',
  successBorder: 'rgba(5, 150, 105, 0.30)',
  successText: '#047857',
  dangerBg: 'rgba(244, 63, 94, 0.10)',
  dangerBorder: 'rgba(225, 29, 72, 0.30)',
  dangerText: '#BE123C',
  warnBg: 'rgba(245, 158, 11, 0.12)',
  warnBorder: 'rgba(217, 119, 6, 0.32)',
  warnText: '#92400E',
  infoBg: 'rgba(14, 165, 233, 0.12)',
  infoBorder: 'rgba(2, 132, 199, 0.30)',
  infoText: '#0369A1',
};

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  canvas: '#0B101B',
  surface: '#131A29',
  elevated: '#1C2538',
  navActive: '#262B54',
  border: '#222B3E',
  borderStrong: '#334155',
  ink: '#F8FAFC',
  inkSecondary: '#CBD5E1',
  inkMuted: '#94A3B8',
  ctaBg: '#6366F1',
  ctaHover: '#4F46E5',
  ctaFg: '#FFFFFF',
  accent: '#818CF8',
  accentSoft: '#1E1F42',
  accentBorder: '#4338CA',
  accentInk: '#C7D2FE',
  successBg: 'rgba(16, 185, 129, 0.14)',
  successBorder: 'rgba(16, 185, 129, 0.30)',
  successText: '#34D399',
  dangerBg: 'rgba(244, 63, 94, 0.14)',
  dangerBorder: 'rgba(244, 63, 94, 0.32)',
  dangerText: '#FDA4AF',
  warnBg: 'rgba(245, 158, 11, 0.14)',
  warnBorder: 'rgba(245, 158, 11, 0.32)',
  warnText: '#FDE68A',
  infoBg: 'rgba(14, 165, 233, 0.14)',
  infoBorder: 'rgba(14, 165, 233, 0.32)',
  infoText: '#7DD3FC',
};

interface ThemeContextValue {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  cycleThemeMode: () => void;
  palette: ThemePalette;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>('auto');

  const resolved: 'light' | 'dark' =
    themeMode === 'auto'
      ? systemScheme === 'light'
        ? 'light'
        : 'dark'
      : themeMode;

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeMode,
      setThemeMode,
      cycleThemeMode: () =>
        setThemeMode((prev) =>
          prev === 'auto' ? 'dark' : prev === 'dark' ? 'light' : 'auto',
        ),
      palette: resolved === 'dark' ? DARK_PALETTE : LIGHT_PALETTE,
    }),
    [themeMode, resolved],
  );

  return React.createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
