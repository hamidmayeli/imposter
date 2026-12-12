import { useEffect, useState, type ReactNode } from 'react';
import { languages } from './texts';
import { LanguageContext, type Language } from './useLanguage';

const STORAGE_KEY = 'imposter.language';

function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'fa') return saved;
  } catch {
    // storage can be blocked
  }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return tz?.startsWith('Asia/Tehran') ? 'fa' : 'en';
}

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguage] = useState<Language>(initialLanguage);

  useEffect(() => {
    document.documentElement.setAttribute('dir', languages[language].direction);
    document.documentElement.setAttribute('lang', language);
  }, [language]);

  // Only an explicit choice is remembered; until then the time zone decides
  const choose = (next: Language) => {
    setLanguage(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // the choice just won't be remembered
    }
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage: choose }}>
      {children}
    </LanguageContext.Provider>
  );
};
