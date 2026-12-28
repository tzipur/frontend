import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import HomePage from '.';
import { renderPage, t } from '../../test/renderPage';
import { deviceStore } from '../../lib/deviceStore';

describe('HomePage', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('shows the title, then register, login and the guest link with its note (SIGN 3.2)', () => {
    renderPage(<HomePage />);
    expect(screen.getByRole('heading', { name: t('welcome.landing.title') })).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      t('welcome.landing.register'),
      t('welcome.landing.login'),
      t('welcome.landing.guest'),
    ]);
    expect(screen.getByRole('button', { name: t('welcome.landing.guest') })).toHaveAccessibleDescription(
      t('welcome.landing.guestNote'),
    );
  });

  it('login goes to /login without entering guest mode', () => {
    const { auth } = renderPage(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: t('welcome.landing.login') }));
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
    expect(auth.enterGuestMode).not.toHaveBeenCalled();
  });

  it('register goes to /register without entering guest mode', () => {
    const { auth } = renderPage(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: t('welcome.landing.register') }));
    expect(screen.getByTestId('location')).toHaveTextContent('/register');
    expect(auth.enterGuestMode).not.toHaveBeenCalled();
  });

  it('guest enters guest mode and goes to /create', () => {
    const { auth } = renderPage(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: t('welcome.landing.guest') }));
    expect(auth.enterGuestMode).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('location')).toHaveTextContent('/create');
  });

  it('on a known device, guest opens the dialog 16 as a history entry, not guest mode yet (SIGN 3.3)', () => {
    deviceStore.setKnownUser();
    function State() {
      return <output data-testid="state">{JSON.stringify(useLocation().state)}</output>;
    }
    const { auth } = renderPage(<><HomePage /><State /></>);
    fireEvent.click(screen.getByRole('button', { name: t('welcome.landing.guest') }));
    expect(screen.getByTestId('state')).toHaveTextContent('{"knownUser":true}');
    expect(auth.enterGuestMode).not.toHaveBeenCalled();
  });

  it('shows no install banner off iOS', () => {
    vi.useFakeTimers();
    renderPage(<HomePage />);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.queryByText(t('components.installBanner.text'))).not.toBeInTheDocument();
  });

  it('shows the install banner on iOS, then hides it and remembers it was seen', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    vi.useFakeTimers();
    renderPage(<HomePage />);
    act(() => { vi.advanceTimersByTime(1600); });
    expect(screen.getByText(t('components.installBanner.text'))).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.queryByText(t('components.installBanner.text'))).not.toBeInTheDocument();
    expect(sessionStorage.getItem('pwa_banner_seen')).toBe('1');
  });

  it('says the account was deleted, once, after 13a (ACC 2.6)', async () => {
    function Search() {
      return <output data-testid="search">{useLocation().search}</output>;
    }
    renderPage(<><HomePage /><Search /></>, { url: '/?account_deleted=1', withToaster: true });
    expect(await screen.findByText(t('account.deleted'))).toBeInTheDocument();
    expect(screen.getByTestId('search')).toBeEmptyDOMElement();
  });

  it('shows no install banner on iOS once it was seen this session', () => {
    sessionStorage.setItem('pwa_banner_seen', '1');
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    vi.useFakeTimers();
    renderPage(<HomePage />);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.queryByText(t('components.installBanner.text'))).not.toBeInTheDocument();
  });
});
