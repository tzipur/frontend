import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import { deviceStore } from '../lib/deviceStore';
import { makeAuth } from '../test/renderPage';
import RootLayout from './RootLayout';

vi.mock('../components/TopBar', () => ({ default: () => <p>top bar</p> }));

function renderLayout(auth = makeAuth({ isLoggedIn: true, userId: 'u-1' }), url = '/library') {
  const view = render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route element={<RootLayout />}>
            <Route path="/" element={<p>home</p>} />
            <Route path="/library" element={<p>library</p>} />
            <Route path="/login" element={<p>login</p>} />
            <Route path="/register" element={<p>register</p>} />
            <Route path="/terms" element={<p>terms</p>} />
            <Route path="/privacy" element={<p>privacy</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return { auth, unmount: view.unmount };
}

describe('RootLayout', () => {
  it('renders the page', () => {
    renderLayout();
    expect(screen.getByText('library')).toBeInTheDocument();
  });

  it('shows the top bar on the main page (18) for a parent', () => {
    renderLayout(undefined, '/');
    expect(screen.getByText('top bar')).toBeInTheDocument();
  });

  it('shows the top bar with the menu on Landing (01) too (PROF 2.3)', () => {
    renderLayout(makeAuth(), '/');
    expect(screen.getByText('home')).toBeInTheDocument();
    expect(screen.getByText('top bar')).toBeInTheDocument();
  });

  it('logs out on an auth error: forgets this user and the registration data, then goes to login (SEC-20)', () => {
    deviceStore.setKnownUser();
    deviceStore.setConsent({ terms_version: '2026-10-01', marketing_opt_in: false });
    deviceStore.setChildrenDraft([{ nickname: 'נועה' }]);
    localStorage.setItem('user_id', 'u-1');
    sessionStorage.setItem('active_user_id', 'u-1');
    sessionStorage.setItem('guest_mode', 'true');
    const authChanged = vi.fn();
    window.addEventListener('auth_changed', authChanged);
    renderLayout();

    act(() => void window.dispatchEvent(new Event('auth_error')));
    window.removeEventListener('auth_changed', authChanged);

    expect(screen.getByText('login')).toBeInTheDocument();
    expect(deviceStore.getConsent()).toBeNull();
    expect(deviceStore.getChildrenDraft()).toBeNull();
    expect(deviceStore.isKnownUser()).toBe(true);
    expect(localStorage.getItem('user_id')).toBeNull();
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
    expect(sessionStorage.getItem('guest_mode')).toBeNull();
    expect(authChanged).toHaveBeenCalled();
  });

  it('sends an account that never finished registering back to registration (SIGN 2.1)', () => {
    renderLayout(makeAuth({ needsRegistration: true }));
    expect(screen.getByText('register')).toBeInTheDocument();
  });

  it('keeps the legal pages open to an unfinished registration (PROF 2.6)', () => {
    renderLayout(makeAuth({ needsRegistration: true }), '/privacy');
    expect(screen.getByText('privacy')).toBeInTheDocument();
    expect(screen.getByText('top bar')).toBeInTheDocument();
  });

  it('sends a signed-out saved account home, but not from the legal pages', () => {
    renderLayout(makeAuth({ hasSavedId: true }), '/library');
    expect(screen.getByText('home')).toBeInTheDocument();
    renderLayout(makeAuth({ hasSavedId: true }), '/terms');
    expect(screen.getByText('terms')).toBeInTheDocument();
  });

  it('stops listening once it is gone', () => {
    deviceStore.setConsent({ terms_version: '2026-10-01', marketing_opt_in: false });
    const { auth, unmount } = renderLayout();
    unmount();
    window.dispatchEvent(new Event('auth_error'));
    expect(deviceStore.getConsent()).not.toBeNull();
    expect(auth.exitGuestMode).not.toHaveBeenCalled();
  });
});
