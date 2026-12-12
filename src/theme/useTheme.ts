import { createContext, useContext } from 'react';

export const themes = ['case', 'pop'] as const;
export type Theme = (typeof themes)[number];

export const ThemeContext = createContext<{ theme: Theme; setTheme: (theme: Theme) => void } | undefined>(undefined);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within a ThemeProvider');
  return context;
};
