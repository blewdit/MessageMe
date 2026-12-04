import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UiThemeId } from '../types';

export type ThemeMode = 'light' | 'dark';

const THEME_KEY = 'messageme_theme';
const UI_THEME_KEY = 'messageme_ui_theme';

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  uiTheme: UiThemeId | null;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  setUiTheme: (themeId: UiThemeId | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [uiTheme, setUiThemeState] = useState<UiThemeId | null>(() => {
    try {
      const saved = localStorage.getItem(UI_THEME_KEY);
      if (
        saved === 'ui_aurora' ||
        saved === 'ui_obsidian' ||
        saved === 'ui_rose' ||
        saved === 'ui_cyberblue'
      ) {
        return saved;
      }
      return null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'dark' ? '#070B14' : '#FF5238');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage error
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (uiTheme) {
      root.setAttribute('data-ui-theme', uiTheme);
      try {
        localStorage.setItem(UI_THEME_KEY, uiTheme);
      } catch {
        // ignore
      }
    } else {
      root.removeAttribute('data-ui-theme');
      try {
        localStorage.removeItem(UI_THEME_KEY);
      } catch {
        // ignore
      }
    }
  }, [uiTheme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setUiTheme = useCallback((themeId: UiThemeId | null) => {
    setUiThemeState(themeId);
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        uiTheme,
        setTheme,
        toggleTheme,
        setUiTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme должен использоваться внутри ThemeProvider');
  return ctx;
}
