import React from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '../../i18n/LanguageContext';
import { useDocumentMetadata } from '../../hooks/useDocumentMetadata';
import type { Language } from '../../i18n/translations';

/**
 * Headless component that listens to react-router-dom route changes
 * and LanguageContext language switches to dynamically update:
 * - document.title
 * - meta[name="title"]
 * - meta[name="description"]
 * - meta[property="og:title"]
 * - meta[property="og:description"]
 * - meta[name="twitter:title"]
 * - meta[name="twitter:description"]
 *
 * Mount inside <BrowserRouter> and inside <LanguageProvider>.
 */
export const RouteMetadataUpdater: React.FC = () => {
  const location = useLocation();

  let language: Language = 'en';
  try {
    const langContext = useLanguage();
    language = langContext.language;
  } catch {
    // Graceful fallback to 'en' or saved localStorage preference if mounted outside LanguageProvider
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('schoolpay_language');
      if (saved === 'am' || saved === 'en') {
        language = saved;
      }
    }
  }

  useDocumentMetadata(location.pathname, language);

  return null;
};

export default RouteMetadataUpdater;
