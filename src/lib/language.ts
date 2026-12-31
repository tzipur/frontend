import i18next from 'i18next';
import { deviceStore } from './deviceStore';

/**
 * The app's language (PROF 3.3, My account): Hebrew or English, chosen on the
 * device like the theme, and kept on logout. Hebrew when nothing was chosen.
 * Each page's direction follows it (i18n.dir()): right to left for Hebrew.
 */
export const LANGUAGES = ['he', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'he';

/** Each language's name in its own language, as the picker shows it. */
export const LANGUAGE_NAMES: Record<Language, string> = { he: 'עברית', en: 'English' };

export const LANGUAGE_KEY = 'language';

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language);
}

/** The language chosen on this device, or Hebrew. */
export function storedLanguage(): Language {
  const value = deviceStore.local.get(LANGUAGE_KEY);
  return isLanguage(value) ? value : DEFAULT_LANGUAGE;
}

/** Shows the app in this language and keeps the choice on the device. */
export function setLanguage(language: Language) {
  deviceStore.local.set(LANGUAGE_KEY, language);
  void i18next.changeLanguage(language);
}

/** The page's lang and dir follow the language: screen readers and the browser read them. */
export function syncDocumentLanguage(language: string) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language;
  document.documentElement.dir = i18next.dir(language);
}
