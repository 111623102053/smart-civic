import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en';
import ta from './ta';

export const LANG_KEY = 'smartcivic.language';

const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(LANG_KEY) : null;

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ta: { translation: ta },
  },
  lng: stored === 'ta' ? 'ta' : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

i18n.on('languageChanged', (lng) => {
  localStorage.setItem(LANG_KEY, lng);
  document.documentElement.lang = lng;
});

document.documentElement.lang = i18n.language;

export default i18n;
