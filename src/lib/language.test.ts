import { afterEach, describe, expect, it } from 'vitest';
import i18n from 'i18next';
import { setLanguage, storedLanguage } from './language';

describe('the language', () => {
  afterEach(async () => {
    await i18n.changeLanguage('he');
  });

  it('is Hebrew until one is chosen, and for a value it does not know', () => {
    expect(storedLanguage()).toBe('he');
    localStorage.setItem('language', 'fr');
    expect(storedLanguage()).toBe('he');
  });

  it('shows the app in the chosen one and keeps it on the device', () => {
    setLanguage('en');
    expect(storedLanguage()).toBe('en');
    expect(i18n.language).toBe('en');
    expect(i18n.t('account.title')).toBe('My account');
  });

  it('turns the page left to right for English and back for Hebrew', () => {
    setLanguage('en');
    expect(document.documentElement).toHaveAttribute('lang', 'en');
    expect(document.documentElement).toHaveAttribute('dir', 'ltr');
    setLanguage('he');
    expect(document.documentElement).toHaveAttribute('lang', 'he');
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });
});
