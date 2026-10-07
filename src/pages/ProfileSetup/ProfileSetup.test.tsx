import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import ProfileSetupPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { deviceStore } from '../../lib/deviceStore';

interface Child {
  id: string;
  nickname: string;
  age?: number;
  gender?: string;
  favoriteAnimal?: string;
  hobby?: string;
}

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  isPending: false,
  profile: undefined as { children: Child[] } | undefined,
}));
vi.mock('../../api', () => ({
  useProfile: () => ({ data: mocks.profile, isLoading: false }),
  useUpdateProfile: () => ({ mutate: mocks.mutate, isPending: mocks.isPending }),
}));

const noa: Child = { id: 'c1', nickname: 'נועה', age: 5, gender: 'girl', favoriteAnimal: 'cat', hobby: 'ציור' };
const itai: Child = { id: 'c2', nickname: 'איתי', age: 7, gender: 'boy', favoriteAnimal: 'lion', hobby: '' };

const button = (name: string) => screen.getByRole('button', { name });
const nicknameInput = () => screen.getByPlaceholderText(t('profile.nickname.placeholder'));
const startCreating = () => button(t('profile.startCreating'));
// profile.delete and profile.confirmDelete share a label; the modal's button renders last.
const confirmInModal = () => screen.getAllByRole('button', { name: t('profile.confirmDelete') }).at(-1)!;

function renderProfile() {
  return renderPage(<ProfileSetupPage />, { path: '/profile', auth: { isLoggedIn: true, userId: 'u-1' } });
}

function addChild(nickname: string) {
  fireEvent.click(button(t('profile.addChild')));
  fireEvent.change(nicknameInput(), { target: { value: nickname } });
}

describe('ProfileSetup', () => {
  beforeEach(() => {
    mocks.mutate.mockReset();
    mocks.isPending = false;
    mocks.profile = { children: [noa, itai] };
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.classList.remove('dark');
  });

  it('shows the saved children collapsed with their age and hobby', async () => {
    renderProfile();
    expect(screen.getByRole('heading', { name: t('profile.title') })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'נועה' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'איתי' })).toBeInTheDocument();
    expect(screen.getByText(/ציור/)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(t('profile.nickname.placeholder'))).not.toBeInTheDocument();
    await waitFor(() => expect(startCreating()).toBeEnabled());
  });

  it('a saved child opens for editing and closes again', () => {
    renderProfile();
    fireEvent.click(screen.getByRole('heading', { name: 'נועה' }));
    expect(nicknameInput()).toHaveValue('נועה');
    expect(button(t('profile.delete'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('heading', { name: 'נועה' }));
    expect(screen.queryByPlaceholderText(t('profile.nickname.placeholder'))).not.toBeInTheDocument();
  });

  it('with no children, creating a story is disabled', async () => {
    mocks.profile = { children: [] };
    renderProfile();
    await waitFor(() => expect(startCreating()).toBeDisabled());
  });

  it('add child opens an empty form with a cancel button', () => {
    mocks.profile = { children: [] };
    renderProfile();
    fireEvent.click(button(t('profile.addChild')));
    expect(nicknameInput()).toHaveValue('');
    expect(screen.getByRole('heading', { name: t('profile.newChild', 'ילד חדש') })).toBeInTheDocument();
    expect(button(t('profile.cancel'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('profile.delete') })).not.toBeInTheDocument();
  });

  it('cancel removes a child that was never saved', () => {
    renderProfile();
    addChild('דני');
    fireEvent.click(button(t('profile.cancel')));
    expect(screen.queryByRole('heading', { name: 'דני' })).not.toBeInTheDocument();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it('saves a new child together with the saved ones, the new one without an id', async () => {
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess());
    renderProfile();
    addChild('דני');
    fireEvent.click(button('6'));
    fireEvent.click(button(t('profile.gender.other')));
    fireEvent.click(button('🐬'));
    fireEvent.change(screen.getByPlaceholderText(t('profile.hobby.placeholder')), { target: { value: 'שחייה' } });
    fireEvent.click(button(t('profile.save')));

    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    expect(mocks.mutate.mock.calls[0][0]).toEqual({
      children: [
        noa,
        itai,
        { id: null, nickname: 'דני', age: 6, gender: 'other', favoriteAnimal: 'dolphin', hobby: 'שחייה' },
      ],
    });
    await waitFor(() => expect(screen.queryByPlaceholderText(t('profile.nickname.placeholder'))).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'דני' })).toBeInTheDocument();
  });

  it('a new child that failed to save stays open', async () => {
    renderProfile();
    addChild('דני');
    fireEvent.click(button(t('profile.save')));
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
    expect(nicknameInput()).toHaveValue('דני');
    expect(button(t('profile.cancel'))).toBeInTheDocument();
  });

  it('an empty nickname is required and nothing is saved', async () => {
    renderProfile();
    fireEvent.click(button(t('profile.addChild')));
    fireEvent.click(button(t('profile.save')));
    expect(await screen.findByText(t('profile.nickname.required'))).toBeInTheDocument();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it('a nickname with digits or symbols is rejected', async () => {
    renderProfile();
    addChild('דני2!');
    fireEvent.click(button(t('profile.save')));
    expect(await screen.findByText(t('profile.nickname.invalid'))).toBeInTheDocument();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it('a nickname another child already has, in any case, is rejected', async () => {
    mocks.profile = { children: [{ ...noa, nickname: 'Noa' }] };
    renderProfile();
    addChild('noa ');
    fireEvent.click(button(t('profile.save')));
    expect(await screen.findByText(t('profile.duplicateName', 'שם זה כבר קיים, נא לבחור שם אחר'))).toBeInTheDocument();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it('deleting a saved child asks first and sends the others', async () => {
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess());
    renderProfile();
    fireEvent.click(screen.getByRole('heading', { name: 'נועה' }));
    fireEvent.click(button(t('profile.delete')));
    expect(screen.getByRole('heading', { name: t('profile.deleteConfirmTitle') })).toBeInTheDocument();
    expect(mocks.mutate).not.toHaveBeenCalled();

    fireEvent.click(confirmInModal());
    expect(mocks.mutate.mock.calls[0][0]).toEqual({ children: [itai] });
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'נועה' })).not.toBeInTheDocument());
    expect(screen.queryByText(t('profile.deleteConfirmTitle'))).not.toBeInTheDocument();
  });

  it('cancelling the delete keeps the child', () => {
    renderProfile();
    fireEvent.click(screen.getByRole('heading', { name: 'נועה' }));
    fireEvent.click(button(t('profile.delete')));
    // The child's form has its own cancel button; the modal's renders last.
    fireEvent.click(screen.getAllByRole('button', { name: t('profile.cancel') }).at(-1)!);
    expect(screen.queryByText(t('profile.deleteConfirmTitle'))).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'נועה' })).toBeInTheDocument();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it('a failed delete keeps the child', () => {
    renderProfile();
    fireEvent.click(screen.getByRole('heading', { name: 'נועה' }));
    fireEvent.click(button(t('profile.delete')));
    fireEvent.click(confirmInModal());
    expect(mocks.mutate).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'נועה' })).toBeInTheDocument();
  });

  it('log out ends the session and goes to login', () => {
    localStorage.setItem('user_id', 'u-1');
    sessionStorage.setItem('active_user_id', 'u-1');
    const authChanged = vi.fn();
    window.addEventListener('auth_changed', authChanged);
    renderProfile();
    fireEvent.click(button('Log out'));
    window.removeEventListener('auth_changed', authChanged);
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
    expect(authChanged).toHaveBeenCalled();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });

  it('log out forgets the registration consent and children draft, but not that this device registered (SEC-20)', () => {
    deviceStore.setKnownUser();
    deviceStore.setConsent({ terms_version: '2026-10-01', marketing_opt_in: true });
    deviceStore.setChildrenDraft([{ nickname: 'נועה' }]);
    renderProfile();
    fireEvent.click(button('Log out'));
    expect(deviceStore.getConsent()).toBeNull();
    expect(deviceStore.getChildrenDraft()).toBeNull();
    expect(deviceStore.isKnownUser()).toBe(true);
  });

  it('deleting the profile asks first, then forgets the user and goes home', () => {
    localStorage.setItem('user_id', 'u-1');
    renderProfile();
    fireEvent.click(button(t('profile.deleteProfile', 'מחיקת פרופיל')));
    expect(screen.getByRole('heading', { name: t('profile.deleteProfileConfirmTitle', 'מחיקת פרופיל') })).toBeInTheDocument();
    expect(localStorage.getItem('user_id')).toBe('u-1');
    fireEvent.click(confirmInModal());
    expect(localStorage.getItem('user_id')).toBeNull();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it('cancelling the profile delete keeps the user', () => {
    localStorage.setItem('user_id', 'u-1');
    renderProfile();
    fireEvent.click(button(t('profile.deleteProfile', 'מחיקת פרופיל')));
    fireEvent.click(button(t('profile.cancel')));
    expect(localStorage.getItem('user_id')).toBe('u-1');
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });

  it('go to library opens the library', () => {
    renderProfile();
    fireEvent.click(button(t('profile.goToLibrary')));
    expect(screen.getByTestId('location')).toHaveTextContent('/library');
  });

  it('start creating goes to /create once the form is valid', async () => {
    renderProfile();
    await waitFor(() => expect(startCreating()).toBeEnabled());
    fireEvent.click(startCreating());
    expect(screen.getByTestId('location')).toHaveTextContent('/create');
  });

  it('both footer buttons are disabled while saving', () => {
    mocks.isPending = true;
    renderProfile();
    expect(button(t('profile.goToLibrary'))).toBeDisabled();
    expect(screen.queryByRole('button', { name: t('profile.startCreating') })).not.toBeInTheDocument();
  });

  it('the theme button switches dark mode and remembers it', () => {
    renderProfile();
    fireEvent.click(button('Toggle dark mode'));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    fireEvent.click(button('Toggle dark mode'));
    expect(document.documentElement).not.toHaveClass('dark');
    expect(localStorage.getItem('theme')).toBe('light');
  });
});
