import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import LanguagePicker from './LanguagePicker';

describe('LanguagePicker', () => {
  it('names each language in its own language, the current one pressed', () => {
    render(<LanguagePicker />);
    const group = screen.getByRole('group', { name: 'שפה' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'עברית' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('lang', 'en');
  });

  it('switches the app at once and keeps the choice', async () => {
    render(<LanguagePicker />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'English' })));
    expect(i18n.language).toBe('en');
    expect(localStorage.getItem('language')).toBe('en');
    expect(screen.getByRole('group', { name: 'Language' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
  });
});
