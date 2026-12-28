import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import PasswordPage from './PasswordPage';
import DeletePage from './DeletePage';
import { renderPage, t } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({
  changePassword: vi.fn(),
  deleteAccount: vi.fn(),
  checkNewPassword: vi.fn(),
  signOutOthers: vi.fn(),
  logOutAndReload: vi.fn(),
  leaveDeletedAccount: vi.fn(),
  useLibraryStories: vi.fn(),
  useFamilyChildren: vi.fn(),
}));
vi.mock('./lib/accountFlow', () => ({ changePassword: mocks.changePassword, deleteAccount: mocks.deleteAccount }));
vi.mock('../Register/components/NewPasswordField', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../Register/components/NewPasswordField')>()),
  checkNewPassword: mocks.checkNewPassword,
}));
vi.mock('../Login/lib/signInFlow', () => ({ signOutOthers: mocks.signOutOthers }));
vi.mock('../../lib/account', () => ({ logOutAndReload: mocks.logOutAndReload, leaveDeletedAccount: mocks.leaveDeletedAccount }));
vi.mock('../../api', () => ({ useLibraryStories: mocks.useLibraryStories, useFamilyChildren: mocks.useFamilyChildren }));

const EMAIL = 'parent@example.com';
const parent = { isLoggedIn: true, userId: 'u-1', session: { user: { email: EMAIL } } as never };
const noEmail = { isLoggedIn: true, userId: 'u-2', session: { user: {} } as never };

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.checkNewPassword.mockResolvedValue(null);
  mocks.signOutOthers.mockResolvedValue(true);
  mocks.useLibraryStories.mockReturnValue({ data: undefined });
  mocks.useFamilyChildren.mockReturnValue({ data: undefined });
});

describe('Change password (12)', () => {
  const open = (auth: object = parent) => renderPage(<PasswordPage />, { path: '/account/password', auth, withToaster: true });
  const type = (current: string, next: string) => {
    fireEvent.change(screen.getByLabelText(t('account.password.current')), { target: { value: current } });
    fireEvent.change(screen.getByLabelText(t('account.password.new')), { target: { value: next } });
  };
  const save = () => fireEvent.click(screen.getByRole('button', { name: t('account.password.save') }));

  it('sends an account with no email back to 08', () => {
    open(noEmail);
    expect(screen.getByTestId('location')).toHaveTextContent('/account');
  });

  it('changes the password, ends the other sessions and goes back', async () => {
    mocks.changePassword.mockResolvedValue(null);
    open();
    expect(screen.getByRole('button', { name: t('account.password.save') })).toBeDisabled();
    type('Old-pass1', 'New-pass22');
    save();
    await screen.findByText(t('account.password.changed'));
    expect(mocks.changePassword).toHaveBeenCalledWith(EMAIL, 'Old-pass1', 'New-pass22', expect.any(Function));
    expect(mocks.signOutOthers).toHaveBeenCalledTimes(1);
    // The toast can show before the router's (low-priority) page change lands.
    expect(await screen.findByTestId('location')).toHaveTextContent('/account');
  });

  it('keeps the other sessions when the box is cleared', async () => {
    mocks.changePassword.mockResolvedValue(null);
    open();
    fireEvent.click(screen.getByRole('checkbox', { name: t('account.password.signOutOthers') }));
    type('Old-pass1', 'New-pass22');
    save();
    await screen.findByText(t('account.password.changed'));
    expect(mocks.signOutOthers).not.toHaveBeenCalled();
  });

  it('says SIGN E-33 when the other sessions stay', async () => {
    mocks.changePassword.mockResolvedValue(null);
    mocks.signOutOthers.mockResolvedValue(false);
    open();
    type('Old-pass1', 'New-pass22');
    save();
    expect(await screen.findByText(t('signin.errors.E33'))).toBeInTheDocument();
  });

  it('refuses the current password as the new one before sending', async () => {
    open();
    type('Same-pass1', 'Same-pass1');
    save();
    expect(await screen.findByText(t('signin.errors.E32'))).toBeInTheDocument();
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it('clears a wrong current password and shows E-90 under it', async () => {
    mocks.changePassword.mockResolvedValue('ACC_E90');
    open();
    type('wrong', 'New-pass22');
    save();
    expect(await screen.findByText(t('account.errors.E90'))).toBeInTheDocument();
    const current = screen.getByLabelText(t('account.password.current'));
    expect(current).toHaveValue('');
    expect(current).toHaveFocus();
  });

  it('shows a refused new password under its field', async () => {
    mocks.changePassword.mockResolvedValue('E31');
    open();
    type('Old-pass1', 'password123');
    save();
    expect(await screen.findByText(t('register.errors.E31'))).toBeInTheDocument();
  });

  it('logs out when the password belongs to another account', async () => {
    mocks.changePassword.mockResolvedValue('switched');
    open();
    type('Old-pass1', 'New-pass22');
    save();
    await waitFor(() => expect(mocks.logOutAndReload).toHaveBeenCalledTimes(1));
  });

  it('shows the password with the eye, and links to forgot password', () => {
    open();
    // Two eye buttons, each named for its own field (ACC 3.2).
    expect(screen.queryByRole('button', { name: t('register.step3.show') })).not.toBeInTheDocument();
    const currentEye = screen.getByRole('button', { name: t('account.password.showCurrent') });
    const newEye = screen.getByRole('button', { name: t('account.password.showNew') });
    fireEvent.click(currentEye);
    expect(currentEye).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(t('account.password.current'))).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText(t('account.password.new'))).toHaveAttribute('type', 'password');
    fireEvent.click(newEye);
    expect(newEye).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(t('account.password.new'))).toHaveAttribute('type', 'text');
    expect(screen.getByRole('link', { name: t('account.password.forgot') })).toHaveAttribute('href', '/reset-password');
  });
});

describe('Delete account (13a)', () => {
  const open = (auth: object = parent) => renderPage(<DeletePage />, { path: '/account/delete', auth, withToaster: true });
  const submit = () => screen.getByRole('button', { name: t('account.deleteAccount.submit') });
  const fill = (password = 'Secret-pass1') => {
    fireEvent.change(screen.getByLabelText(t('account.deleteAccount.password')), { target: { value: password } });
    fireEvent.click(screen.getByRole('checkbox', { name: t('account.deleteAccount.understand') }));
  };

  it('sends an account with no email back to 08', () => {
    open(noEmail);
    expect(screen.getByTestId('location')).toHaveTextContent('/account');
  });

  it('says what goes, with the counts once known', () => {
    mocks.useLibraryStories.mockReturnValue({ data: { stories: [{}, {}], ready: [{}] } });
    mocks.useFamilyChildren.mockReturnValue({ data: { children: [{}] } });
    open();
    expect(screen.getByText(t('account.deleteAccount.storiesCount', { count: 3 }))).toBeInTheDocument();
    expect(screen.getByText(t('account.deleteAccount.childrenCount', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(t('account.deleteAccount.email'))).toBeInTheDocument();
    expect(mocks.useLibraryStories).toHaveBeenCalledWith('u-1');
  });

  it('says what goes without numbers while counting, and with no children', () => {
    open();
    expect(screen.getByText(t('account.deleteAccount.stories'))).toBeInTheDocument();
    expect(screen.getByText(t('account.deleteAccount.children'))).toBeInTheDocument();
    mocks.useFamilyChildren.mockReturnValue({ data: { children: [] } });
    open();
    expect(screen.getByText(t('account.deleteAccount.noChildren'))).toBeInTheDocument();
  });

  it('deletes only with the password and the box ticked, then leaves', async () => {
    mocks.deleteAccount.mockResolvedValue(null);
    open();
    expect(screen.queryByRole('button', { name: t('register.step3.show') })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(t('account.deleteAccount.password')), { target: { value: 'Secret-pass1' } });
    expect(submit()).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: t('account.deleteAccount.understand') }));
    fireEvent.click(submit());
    await waitFor(() => expect(mocks.leaveDeletedAccount).toHaveBeenCalledTimes(1));
    expect(mocks.deleteAccount).toHaveBeenCalledWith(EMAIL, 'Secret-pass1', expect.any(Function));
    expect(submit()).toHaveAttribute('aria-busy', 'true');
  });

  it.each(['ACC_E90', 'ACC_E92'] as const)('clears the password and shows %s under it', async (error) => {
    mocks.deleteAccount.mockResolvedValue(error);
    open();
    fill();
    fireEvent.click(submit());
    expect(await screen.findByText(t(`account.errors.${error.slice(4)}`))).toBeInTheDocument();
    expect(screen.getByLabelText(t('account.deleteAccount.password'))).toHaveValue('');
    expect(mocks.leaveDeletedAccount).not.toHaveBeenCalled();
  });

  it('offers a retry for E-91', async () => {
    mocks.deleteAccount.mockResolvedValueOnce('ACC_E91').mockResolvedValueOnce(null);
    open();
    fill();
    fireEvent.click(submit());
    await screen.findByText(t('account.errors.E91'));
    fireEvent.click(screen.getByRole('button', { name: t('register.retry') }));
    await waitFor(() => expect(mocks.leaveDeletedAccount).toHaveBeenCalledTimes(1));
  });

  it('goes back to 08 on cancel', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: t('account.cancel') }));
    expect(screen.getByTestId('location')).toHaveTextContent('/account');
  });
});
