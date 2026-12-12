import { createContext, useContext } from 'react';
import type { languages } from './texts';

export type Language = keyof typeof languages;

export const LanguageContext = createContext<{ language: Language; setLanguage: (lang: Language) => void } | undefined>(undefined);

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within a LanguageProvider');
  return context;
};
