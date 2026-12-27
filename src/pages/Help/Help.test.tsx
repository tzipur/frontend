import { describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import FaqPage from './FaqPage';
import TipsPage from './TipsPage';
import AccessibilityPage from './AccessibilityPage';
import { renderPage, t } from '../../test/renderPage';

describe('Tips (25)', () => {
  it('shows the five tips to anyone', () => {
    renderPage(<TipsPage />, { path: '/tips' });
    expect(screen.getByRole('heading', { level: 1, name: t('tips.title') })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(5);
    expect(screen.getByText(t('tips.items.edit.text'))).toBeInTheDocument();
  });
});

describe('FAQ (13b)', () => {
  it('starts with the first two answers open', () => {
    renderPage(<FaqPage />, { path: '/faq' });
    const questions = screen.getAllByRole('button');
    expect(questions.map((q) => q.getAttribute('aria-expanded'))).toEqual(['true', 'true', 'false', 'false', 'false']);
    expect(screen.getByRole('region', { name: t('faq.items.illustrations.q') })).toBeVisible();
    expect(screen.queryByRole('region', { name: t('faq.items.safe.q') })).not.toBeInTheDocument();
  });

  it('opens and closes an answer', () => {
    renderPage(<FaqPage />, { path: '/faq' });
    const safe = screen.getByRole('button', { name: t('faq.items.safe.q') });
    fireEvent.click(safe);
    expect(safe).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: t('faq.items.safe.q') })).toHaveTextContent(t('faq.items.safe.a'));
    fireEvent.click(screen.getByRole('button', { name: t('faq.items.illustrations.q') }));
    expect(screen.queryByRole('region', { name: t('faq.items.illustrations.q') })).not.toBeInTheDocument();
  });

  it('links to the contact form', () => {
    renderPage(<FaqPage />, { path: '/faq' });
    expect(screen.getByRole('link', { name: t('faq.contact') })).toHaveAttribute('href', '/contact');
  });
});

it('shows the accessibility statement placeholder', () => {
  renderPage(<AccessibilityPage />, { path: '/accessibility' });
  expect(screen.getByRole('heading', { level: 1, name: t('accessibility.title') })).toBeInTheDocument();
  expect(screen.getByText(t('accessibility.placeholder'))).toBeInTheDocument();
});
