import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AccountPage from '.';
import { makeAuth, renderPage, t } from '../../test/renderPage';
import { AuthContext } from '../../contexts/AuthContext';
import { OpenLogoutContext } from '../../layouts/shell';

const mocks = vi.hoisted(() => ({ useFamilyChildren: vi.fn() }));
vi.mock('../../api', () => ({ useFamilyChildren: mocks.useFamilyChildren }));

const child = (id: string, birth_year: number, avatar_id: string) => ({
  child_user_id: id, child_nickname: id, birth_year, gender: null, avatar_id, interests: [],
});
const parent = { isLoggedIn: true, userId: 'u-1', session: { user: { email: 'parent@example.com' } } as never };

describe('My account (08)', () => {
  beforeEach(() => {
    mocks.useFamilyChildren.mockReset().mockReturnValue({ data: { children: [] } });
  });

  it('sends a visitor who is not signed in to the start', () => {
    renderPage(<AccountPage />, { path: '/account' });
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it('shows the email and every row', () => {
    renderPage(<AccountPage />, { path: '/account', auth: parent });
    expect(screen.getByText('parent@example.com')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: new RegExp(t('account.children')) })).toHaveAttribute('href', '/children');
    expect(screen.getByText(t('account.noChildren'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('account.changeEmail') })).toHaveAttribute('href', '/account/email');
    expect(screen.getByRole('link', { name: t('account.changePassword') })).toHaveAttribute('href', '/account/password');
    expect(screen.getByRole('link', { name: t('account.delete') })).toHaveAttribute('href', '/account/delete');
    expect(mocks.useFamilyChildren).toHaveBeenCalledWith(true);
  });

  it('lets the parent choose the language, named by its row', () => {
    renderPage(<AccountPage />, { path: '/account', auth: parent });
    expect(screen.getByRole('heading', { name: t('account.preferences') })).toBeInTheDocument();
    const picker = screen.getByRole('group', { name: t('language.label') });
    expect(picker).toContainElement(screen.getByRole('button', { name: 'English' }));
  });

  it('has no delete row for a staff account: it is removed by hand (ADM 2.9)', () => {
    const staff = { user: { email: 'staff@example.com', is_anonymous: false, app_metadata: { role: 'admin' } } } as never;
    renderPage(<AccountPage />, { path: '/account', auth: { ...parent, session: staff } });
    expect(screen.getByRole('link', { name: t('account.changePassword') })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: t('account.delete') })).not.toBeInTheDocument();
  });

  it('shows the three oldest children\'s figures', () => {
    mocks.useFamilyChildren.mockReturnValue({
      data: { children: [child('a', 2021, 'fox'), child('b', 2018, 'owl'), child('c', 2019, 'lion'), child('d', 2017, 'bear')] },
    });
    renderPage(<AccountPage />, { path: '/account', auth: parent });
    expect(screen.queryByText(t('account.noChildren'))).not.toBeInTheDocument();
    const row = screen.getByRole('link', { name: new RegExp(t('account.children')) });
    expect(row.querySelectorAll('[aria-hidden="true"] > span')).toHaveLength(3);
  });

  it('opens the logout dialog (10)', () => {
    const openLogout = vi.fn();
    render(
      <AuthContext.Provider value={makeAuth(parent)}>
        <OpenLogoutContext.Provider value={openLogout}>
          <MemoryRouter>
            <AccountPage />
          </MemoryRouter>
        </OpenLogoutContext.Provider>
      </AuthContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: t('menu.logout') }));
    expect(openLogout).toHaveBeenCalledTimes(1);
  });
});
