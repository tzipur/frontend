import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import he from './locales/he.json';
import { storedLanguage, syncDocumentLanguage } from './lib/language';

// The page's lang and dir follow the language, from the first render on.
i18n.on('languageChanged', syncDocumentLanguage);

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      he: { translation: he }
    },
    // The language chosen on this device (PROF 3.3), Hebrew by default.
    lng: storedLanguage(),
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false // react already safes from xss
    }
  });

export default i18n;
