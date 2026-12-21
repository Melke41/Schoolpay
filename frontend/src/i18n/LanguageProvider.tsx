import { useState, useEffect, type ReactNode } from 'react';
import { type Language, translations, type TranslationKey } from './translations';

import { LanguageContext } from './useLanguage';

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('schoolpay_language');
    return saved === 'am' || saved === 'en' ? (saved as Language) : 'en';
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('schoolpay_language', lang);
    document.documentElement.lang = lang === 'am' ? 'am' : 'en';
  };

  const t = (key: TranslationKey): string => {
    return (
      (translations[language] as Record<TranslationKey, string>)?.[key] ||
      translations.en[key] ||
      key
    );
  };

  useEffect(() => {
    document.documentElement.lang = language === 'am' ? 'am' : 'en';
  }, [language]);

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t,
        isAmharic: language === 'am',
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};
