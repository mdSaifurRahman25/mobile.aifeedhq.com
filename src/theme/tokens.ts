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
  canvas: '#FFFFFF',
  surface: '#F8FAFC',
  elevated: '#F1F5F9',
  navActive: '#F3E8FF',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  ink: '#1D293D',
  inkSecondary: '#45556C',
  inkMuted: '#64748B',
  ctaBg: '#9810FA',
  ctaHover: '#8200DA',
  ctaFg: '#FFFFFF',
  accent: '#9810FA',
  accentSoft: '#F3E8FF',
  accentBorder: '#D8B4FE',
  accentInk: '#7E22CE',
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
  canvas: '#030712',
  surface: '#0B1120',
  elevated: '#111827',
  navActive: '#21153B',
  border: '#1D293D',
  borderStrong: '#314158',
  ink: '#F8FAFC',
  inkSecondary: '#CBD5E1',
  inkMuted: '#90A1B9',
  ctaBg: '#9810FA',
  ctaHover: '#8200DA',
  ctaFg: '#FFFFFF',
  accent: '#AC4BFF',
  accentSoft: '#220B3D',
  accentBorder: '#59168B',
  accentInk: '#C99DFF',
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
