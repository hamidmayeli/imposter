import { useLanguage } from './useLanguage';

/** Formats numbers with the digits of the current language. */
export function useNum() {
  const { language } = useLanguage();
  const locale = language === 'fa' ? 'fa-IR' : 'en-US';
  return (value: number, minDigits = 1) =>
    value.toLocaleString(locale, { useGrouping: false, minimumIntegerDigits: minDigits });
}
