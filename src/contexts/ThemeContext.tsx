import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type CkcTheme = 'dark' | 'light';

interface ThemeContextValue {
  theme: CkcTheme;
  isLight: boolean;
  setTheme: (next: CkcTheme) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'ckc_theme';

function readCookieTheme(): CkcTheme | null {
  if (typeof document === 'undefined') return null;
  const match = /(?:^|;\s*)ckc_theme=(light|dark)(?:;|$)/.exec(document.cookie);
  return match ? (match[1] as CkcTheme) : null;
}

function getInitialTheme(): CkcTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // ignore storage errors
  }
  const fromCookie = readCookieTheme();
  if (fromCookie) return fromCookie;
  return 'light';
}

function applyThemeToDocument(theme: CkcTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.classList.toggle('theme-light', theme === 'light');
  root.classList.toggle('theme-dark', theme === 'dark');
  root.style.colorScheme = theme;
}

function persistTheme(theme: CkcTheme) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
  try {
    const host = window.location.hostname.toLowerCase();
    const domainPart =
      host === 'chessknightclub.in' || host.endsWith('.chessknightclub.in')
        ? '; domain=.chessknightclub.in'
        : '';
    document.cookie = `ckc_theme=${theme}; path=/${domainPart}; max-age=31536000; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  isLight: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<CkcTheme>(() => {
    const initial = getInitialTheme();
    applyThemeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyThemeToDocument(theme);
    persistTheme(theme);
  }, [theme]);

  const setTheme = useCallback((next: CkcTheme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isLight: theme === 'light',
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
