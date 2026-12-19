import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { en } from './en.js';
import { hi } from './hi.js';

const dicts = { en, hi };
const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState(() => (localStorage.getItem('nexora_locale') === 'hi' ? 'hi' : 'en'));
  const setLocale = useCallback((next) => {
    const safe = next === 'hi' ? 'hi' : 'en';
    setLocaleState(safe);
    localStorage.setItem('nexora_locale', safe);
    document.documentElement.lang = safe;
  }, []);

  const t = useCallback((key, fallback) => {
    const parts = key.split('.');
    let node = dicts[locale];
    for (const p of parts) node = node?.[p];
    if (typeof node === 'string') return node;
    let enNode = dicts.en;
    for (const p of parts) enNode = enNode?.[p];
    return typeof enNode === 'string' ? enNode : (fallback ?? key);
  }, [locale]);

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
