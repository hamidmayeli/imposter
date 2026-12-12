import { useEffect, useState, type ReactNode } from 'react';
import { ThemeContext, themes, type Theme } from './useTheme';

const STORAGE_KEY = 'imposter.theme';
const browserColor: Record<Theme, string> = { case: '#ece0c6', pop: '#fff3d6' };

function savedTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return themes.find(theme => theme === saved) ?? 'case';
  } catch {
    return 'case'; // storage can be blocked
  }
}

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setTheme] = useState<Theme>(savedTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', browserColor[theme]);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // the choice just won't be remembered
    }
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
};
