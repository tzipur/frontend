import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import LegacyLoginScreen from '.';
import { renderPage, t } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false }));
vi.mock('../../api', () => ({
  useLogin: () => ({ mutate: mocks.mutate, isPending: mocks.isPending }),
}));

const submit = () => screen.getByRole('button', { name: t('auth.submit') });
const nicknameInput = () => screen.getByPlaceholderText(t('auth.nicknamePlaceholder'));

function typePin(pin: string) {
  for (const digit of pin) fireEvent.click(screen.getByRole('button', { name: digit }));
}

function fillForm(nickname = 'משפחת כהן', pin = '1234') {
  fireEvent.change(nicknameInput(), { target: { value: nickname } });
  typePin(pin);
}

describe('LegacyLogin', () => {
  beforeEach(() => {
    mocks.mutate.mockReset();
    mocks.isPending = false;
  });

  it('shows the title, nickname field, PIN pad and a link to register', () => {
    renderPage(<LegacyLoginScreen />, { path: '/login/pin' });
    expect(screen.getByRole('heading', { name: t('signin.legacy.title') })).toBeInTheDocument();
    expect(nicknameInput()).toBeInTheDocument();
    expect(screen.getByText(t('auth.pinLabel'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('auth.noAccount') })).toHaveAttribute('href', '/register');
  });

  it('keeps submit disabled until there is a nickname and four digits', () => {
    renderPage(<LegacyLoginScreen />, { path: '/login/pin' });
    expect(submit()).toBeDisabled();
    typePin('123');
    fireEvent.change(nicknameInput(), { target: { value: 'כהן' } });
    expect(submit()).toBeDisabled();
    typePin('4');
    expect(submit()).toBeEnabled();
  });

  it('keeps submit disabled when the nickname is only spaces', () => {
    renderPage(<LegacyLoginScreen />, { path: '/login/pin' });
    fillForm('   ');
    expect(submit()).toBeDisabled();
  });

  it('rejects digits and symbols in the nickname', () => {
    renderPage(<LegacyLoginScreen />, { path: '/login/pin' });
    fireEvent.change(nicknameInput(), { target: { value: 'cohen' } });
    fireEvent.change(nicknameInput(), { target: { value: 'cohen1!' } });
    expect(nicknameInput()).toHaveValue('cohen');
  });

  it('takes at most four digits and delete removes the last one', () => {
    renderPage(<LegacyLoginScreen />, { path: '/login/pin' });
    fillForm('כהן', '12345');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(submit()).toBeDisabled();
    typePin('9');
    fireEvent.click(submit());
    expect(mocks.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ code: '1239' }),
      expect.anything(),
    );
  });

  it('sends the trimmed nickname, the PIN and the saved user id', () => {
    localStorage.setItem('user_id', 'u-1');
    renderPage(<LegacyLoginScreen />, { path: '/login/pin' });
    fillForm('  כהן  ', '1234');
    fireEvent.click(submit());
    expect(mocks.mutate).toHaveBeenCalledWith(
      { nickname: 'כהן', code: '1234', user_id: 'u-1' },
      expect.anything(),
    );
  });

  it('on success stores the user, leaves guest mode and asks for an email and password (REG 2.3)', () => {
    mocks.mutate.mockImplementation((_payload, { onSuccess }) => onSuccess({ user_id: 'u-2' }));
    const authChanged = vi.fn();
    window.addEventListener('auth_changed', authChanged);
    const { auth } = renderPage(<LegacyLoginScreen />, { path: '/login/pin' });
    fillForm('כהן', '1234');
    fireEvent.click(submit());
    window.removeEventListener('auth_changed', authChanged);

    expect(localStorage.getItem('user_id')).toBe('u-2');
    expect(localStorage.getItem('nickname')).toBe('כהן');
    // Not signed in yet: the account needs an email and a password first.
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
    expect(auth.exitGuestMode).toHaveBeenCalled();
    expect(authChanged).toHaveBeenCalled();
    expect(screen.getByTestId('location')).toHaveTextContent('/register');
  });

  it('on failure shows the error, clears the PIN and stays', () => {
    mocks.mutate.mockImplementation((_payload, { onError }) => onError(new Error('401')));
    renderPage(<LegacyLoginScreen />, { path: '/login/pin' });
    fillForm('כהן', '1234');
    fireEvent.click(submit());

    expect(screen.getByText(t('auth.error'))).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    expect(nicknameInput()).toHaveValue('כהן');
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });

  it('clears the error as soon as a new digit is typed', () => {
    mocks.mutate.mockImplementation((_payload, { onError }) => onError(new Error('401')));
    renderPage(<LegacyLoginScreen />, { path: '/login/pin' });
    fillForm('כהן', '1234');
    fireEvent.click(submit());
    typePin('5');
    expect(screen.queryByText(t('auth.error'))).not.toBeInTheDocument();
    expect(screen.getByText(t('auth.pinLabel'))).toBeInTheDocument();
  });

  it('disables submit while the request runs', () => {
    mocks.isPending = true;
    renderPage(<LegacyLoginScreen />, { path: '/login/pin' });
    fillForm('כהן', '1234');
    expect(screen.queryByRole('button', { name: t('auth.submit') })).not.toBeInTheDocument();
    const buttons = screen.getAllByRole('button');
    expect(buttons[buttons.length - 1]).toBeDisabled();
  });

  it('prefills the saved nickname only for a device with a saved account', () => {
    localStorage.setItem('nickname', 'כהן');
    renderPage(<LegacyLoginScreen />, { path: '/login/pin', auth: { hasSavedId: true } });
    expect(nicknameInput()).toHaveValue('כהן');
  });

  it('leaves the nickname empty without a saved account', () => {
    localStorage.setItem('nickname', 'כהן');
    renderPage(<LegacyLoginScreen />, { path: '/login/pin', auth: { hasSavedId: false } });
    expect(nicknameInput()).toHaveValue('');
  });
});
