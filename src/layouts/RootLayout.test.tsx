import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import { deviceStore } from '../lib/deviceStore';
import { makeAuth } from '../test/renderPage';
import RootLayout from './RootLayout';

vi.mock('../components/TopBar', () => ({ default: () => null }));

function renderLayout(auth = makeAuth({ isLoggedIn: true, userId: 'u-1' })) {
  const view = render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/library']}>
        <Routes>
          <Route element={<RootLayout />}>
            <Route path="/library" element={<p>library</p>} />
            <Route path="/login" element={<p>login</p>} />
            <Route path="/register" element={<p>register</p>} />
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

  it('stops listening once it is gone', () => {
    deviceStore.setConsent({ terms_version: '2026-10-01', marketing_opt_in: false });
    const { auth, unmount } = renderLayout();
    unmount();
    window.dispatchEvent(new Event('auth_error'));
    expect(deviceStore.getConsent()).not.toBeNull();
    expect(auth.exitGuestMode).not.toHaveBeenCalled();
  });
});
