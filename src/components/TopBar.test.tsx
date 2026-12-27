import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import TopBar from './TopBar';
import type { BarTitle } from '../layouts/shell';
import { t } from '../test/renderPage';

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function renderBar({ url = '/library', title = null as BarTitle | null, isMain = false, isLanding = false } = {}) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <TopBar
        title={title}
        isMain={isMain}
        isLanding={isLanding}
        menuOpen={false}
        onOpenMenu={vi.fn()}
        menuButton={{ current: null }}
      />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

// PROF 2.3: back, the logo in the middle, the menu; the title on a line under them.
describe('TopBar', () => {
  it('the logo opens the home page', () => {
    renderBar({ url: '/library' });
    fireEvent.click(screen.getByRole('link', { name: t('components.topBar.home') }));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
  });

  it.each([
    ['a page', { url: '/library' }],
    ['the main page (18)', { url: '/', isMain: true }],
    ['Landing (01)', { url: '/', isLanding: true }],
  ])('shows the logo on %s', (_, options) => {
    const { container } = renderBar(options);
    const link = screen.getByRole('link', { name: t('components.topBar.home') });
    expect(link.querySelector('img')).toHaveAttribute('alt', '');
    expect(container.querySelectorAll('img')).toHaveLength(1);
  });

  it('puts the title on a line under the logo, hidden from screen readers', () => {
    const { container } = renderBar({ title: { text: 'הילדים שלי', count: '2/5' } });
    const row = container.querySelector('header > div');
    const titleLine = screen.getByText('הילדים שלי').parentElement!;
    expect(row).toContainElement(screen.getByRole('link', { name: t('components.topBar.home') }));
    expect(row).not.toContainElement(titleLine);
    expect(titleLine).toHaveAttribute('aria-hidden', 'true');
    expect(titleLine).toHaveTextContent('2/5');
  });

  it('keeps back and the menu around the logo', () => {
    renderBar({ url: '/library' });
    expect(screen.getByRole('button', { name: t('components.topBar.back') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('components.topBar.menu') })).toBeInTheDocument();
  });
});
