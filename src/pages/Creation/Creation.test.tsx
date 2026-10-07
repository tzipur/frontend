import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import CreationPage from '.';
import { renderPage, t } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  isPending: false,
  profile: undefined as { children: Array<{ id: string; nickname: string }> } | undefined,
}));
vi.mock('../../api', () => ({
  useProfile: () => ({ data: mocks.profile }),
  useGenerateStory: () => ({ mutate: mocks.mutate, isPending: mocks.isPending }),
}));

const submit = () => screen.getByRole('button', { name: t('creation.submit') });
const freeText = () => screen.getByPlaceholderText(t('creation.freeText'));
// The grid button is the last match: the mobile dropdown trigger repeats the chosen track's label.
const track = (id: string) => screen.getAllByRole('button', { name: t(`creation.tracks.${id}`) }).at(-1)!;

const loggedIn = { isLoggedIn: true, userId: 'u-1' };
const blockedResponse = {
  status: 'blocked',
  safety_alert: true,
  validation: {
    is_safe: false,
    reason: 'self_harm',
    message: 'נראה שמדובר במצב שדורש עזרה מקצועית',
    crisis_referrals: { eran: { name: 'ער"ן', phone: '1201', hours: '24/7' } },
  },
};

function renderCreation(auth = {}) {
  return renderPage(<CreationPage />, { path: '/create', auth });
}

describe('Creation', () => {
  beforeEach(() => {
    mocks.mutate.mockReset();
    mocks.isPending = false;
    mocks.profile = undefined;
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('shows the title, every fast track and the free text box', () => {
    renderCreation();
    expect(screen.getByRole('heading', { name: t('creation.title') })).toBeInTheDocument();
    for (const id of ['startle', 'anger', 'withdrawal', 'anxiety', 'touch_aversion', 'hypervigilance', 'emotional_overflow', 'dissociation']) {
      expect(track(id)).toBeInTheDocument();
    }
    expect(freeText()).toBeEnabled();
  });

  it('keeps submit disabled with no track and no text', () => {
    renderCreation();
    expect(submit()).toBeDisabled();
    fireEvent.change(freeText(), { target: { value: '   ' } });
    expect(submit()).toBeDisabled();
    fireEvent.click(submit());
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it('a fast track enables submit and locks the free text box', () => {
    renderCreation();
    fireEvent.click(track('anger'));
    expect(submit()).toBeEnabled();
    expect(freeText()).toBeDisabled();
  });

  it('clicking the selected track again clears it', () => {
    renderCreation();
    fireEvent.click(track('anger'));
    fireEvent.click(track('anger'));
    expect(submit()).toBeDisabled();
    expect(freeText()).toBeEnabled();
  });

  it('a guest sees the signup hint and no child picker', () => {
    mocks.profile = { children: [{ id: 'c1', nickname: 'נועה' }] };
    renderCreation();
    expect(screen.getByRole('link', { name: t('creation.signupHintAction') })).toHaveAttribute('href', '/register');
    expect(screen.queryByText(t('creation.forWhom'))).not.toBeInTheDocument();
  });

  it('a logged in parent with children picks a child, and the story is sent for that child', () => {
    mocks.profile = { children: [{ id: 'c1', nickname: 'נועה' }, { id: 'c2', nickname: 'איתי' }] };
    renderCreation(loggedIn);
    expect(screen.queryByRole('link', { name: t('creation.signupHintAction') })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('creation.selectChildPlaceholder', 'ללא שיוך לילד ספציפי') }));
    fireEvent.click(screen.getByRole('button', { name: 'איתי' }));
    fireEvent.change(freeText(), { target: { value: 'נבהל מרעש חזק' } });
    fireEvent.click(submit());
    expect(mocks.mutate).toHaveBeenCalledWith(
      { user_id: 'u-1', story_brief: { selected_tags: [], incident_description: 'נבהל מרעש חזק', created_for: 'c2' } },
      expect.anything(),
    );
  });

  it('a logged in parent without children sees no child picker', () => {
    mocks.profile = { children: [] };
    renderCreation(loggedIn);
    expect(screen.queryByText(t('creation.forWhom'))).not.toBeInTheDocument();
  });

  it('sends the chosen track with nulls for the missing fields', () => {
    renderCreation();
    fireEvent.click(track('startle'));
    fireEvent.click(submit());
    expect(mocks.mutate).toHaveBeenCalledWith(
      { user_id: null, story_brief: { selected_tags: ['startle'], incident_description: null, created_for: null } },
      expect.anything(),
    );
  });

  it('on success opens the preview of the new story', () => {
    const story = { id: 's-9', title: 'הציפור האמיצה' };
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess({ story }));
    renderCreation(loggedIn);
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    const location = screen.getByTestId('location');
    expect(location).toHaveTextContent('/preview/s-9');
    expect(JSON.parse(location.dataset.state!)).toEqual({ story });
    expect(localStorage.getItem('user_id')).toBeNull();
  });

  it('a guest without an id keeps the id the server created, in the guest slot', () => {
    sessionStorage.setItem('guest_mode', 'true');
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess({ story: { id: 's-1' }, user: { user_id: 'g-7' } }));
    const authChanged = vi.fn();
    window.addEventListener('auth_changed', authChanged);
    renderCreation();
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    window.removeEventListener('auth_changed', authChanged);
    expect(localStorage.getItem('user_id')).toBe('g-7');
    expect(sessionStorage.getItem('guest_user_id')).toBe('g-7');
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
    expect(authChanged).toHaveBeenCalled();
  });

  it('outside guest mode the new id becomes the active user', () => {
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess({ story: { id: 's-1' }, user: { user_id: 'n-3' } }));
    renderCreation();
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    expect(sessionStorage.getItem('active_user_id')).toBe('n-3');
    expect(sessionStorage.getItem('guest_user_id')).toBeNull();
  });

  it('a signed in user never takes over an id from the response', () => {
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess({ story: { id: 's-1' }, user: { user_id: 'other' } }));
    renderCreation(loggedIn);
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    expect(localStorage.getItem('user_id')).toBeNull();
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
  });

  it('a blocked brief shows the safety message and crisis lines and stays on the page', () => {
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess(blockedResponse));
    renderCreation();
    fireEvent.change(freeText(), { target: { value: 'טקסט' } });
    fireEvent.click(submit());
    expect(screen.getByRole('heading', { name: blockedResponse.validation.message })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1201' })).toHaveAttribute('href', 'tel:1201');
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'הבנתי, תודה' }));
    expect(screen.queryByText(blockedResponse.validation.message)).not.toBeInTheDocument();
    expect(freeText()).toHaveValue('טקסט');
  });

  it('a blocked brief returned as an error also shows the safety message', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.mutate.mockImplementation((_p, { onError }) => onError({ response: { data: blockedResponse } }));
    renderCreation();
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    expect(screen.getByText(blockedResponse.validation.message)).toBeInTheDocument();
  });

  it('any other failure shows no safety message and stays on the page', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.mutate.mockImplementation((_p, { onError }) => onError({ response: { status: 500, data: {} } }));
    renderCreation();
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    expect(screen.queryByRole('button', { name: 'הבנתי, תודה' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });

  it('shows the loader and disables submit while the story is generated', () => {
    mocks.isPending = true;
    renderCreation();
    expect(screen.getByRole('img', { name: 'Loading' })).toBeInTheDocument();
    fireEvent.click(track('anger'));
    expect(submit()).toBeDisabled();
  });
});
