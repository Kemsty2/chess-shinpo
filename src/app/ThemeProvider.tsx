import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  applyTheme,
  readStoredThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
  ThemeContext,
  type Theme,
  type ThemePreference,
} from './theme-context';

interface ThemeState {
  preference: ThemePreference;
  theme: Theme;
}

function createInitialState(): ThemeState {
  const preference = readStoredThemePreference();
  const theme = resolveTheme(preference);
  applyTheme(theme);
  return { preference, theme };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ThemeState>(createInitialState);

  useEffect(() => {
    applyTheme(state.theme);
  }, [state.theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, state.preference);
    } catch {
      // Storage may be unavailable (private mode); the in-memory theme still works.
    }
  }, [state.preference]);

  useEffect(() => {
    if (state.preference !== 'system' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      const theme: Theme = media.matches ? 'dark' : 'light';
      setState((previous) =>
        previous.theme === theme ? previous : { ...previous, theme },
      );
    };
    handleChange();
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', handleChange);
      return () => media.removeEventListener('change', handleChange);
    }
    return undefined;
  }, [state.preference]);

  const setTheme = useCallback((theme: Theme) => {
    setState({ preference: theme, theme });
  }, []);

  const setPreference = useCallback((preference: ThemePreference) => {
    setState({ preference, theme: resolveTheme(preference) });
  }, []);

  const toggleTheme = useCallback(() => {
    setState((previous) => {
      const next: Theme = previous.theme === 'dark' ? 'light' : 'dark';
      return { preference: next, theme: next };
    });
  }, []);

  const value = useMemo(
    () => ({
      theme: state.theme,
      preference: state.preference,
      setTheme,
      setPreference,
      toggleTheme,
    }),
    [state.theme, state.preference, setTheme, setPreference, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
