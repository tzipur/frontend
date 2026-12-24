import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import TermsPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { TERMS_VERSION } from '../../api/registration';
import { formatTermsVersion } from '../../lib/legal';

const heading = (key: string) => screen.getByRole('heading', { name: t(key) });

describe('Terms and privacy (PROF 3.8)', () => {
  it('shows both sections, each with the terms version and the placeholder text', () => {
    renderPage(<TermsPage />, { path: '/terms' });
    expect(screen.getByRole('heading', { level: 1, name: t('legal.title') })).toBeInTheDocument();
    expect(heading('legal.terms.title').tagName).toBe('H2');
    expect(heading('legal.privacy.title').tagName).toBe('H2');
    expect(screen.getAllByText(t('legal.version', { date: formatTermsVersion(TERMS_VERSION) }))).toHaveLength(2);
    expect(screen.getByText(t('legal.terms.placeholder'))).toBeInTheDocument();
    expect(screen.getByText(t('legal.privacy.placeholder'))).toBeInTheDocument();
  });

  it('opens /terms at the terms', () => {
    renderPage(<TermsPage />, { path: '/terms' });
    expect(heading('legal.terms.title')).toHaveFocus();
  });

  it('opens /privacy at the privacy policy', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    renderPage(<TermsPage />, { path: '/privacy' });
    expect(heading('legal.privacy.title')).toHaveFocus();
    expect(scroll.mock.contexts).toEqual([heading('legal.privacy.title')]);
    scroll.mockRestore();
  });

  it('writes the version, a YYYY-MM-DD publication date, as DD.MM.YYYY', () => {
    expect(formatTermsVersion('2026-10-01')).toBe('01.10.2026');
  });
});
