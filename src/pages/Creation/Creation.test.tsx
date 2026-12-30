import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { AuthApiError } from '@supabase/supabase-js';
import CreationPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { supabase } from '../../test/supabaseMock';
import { errorKey } from '../Register/lib/errors';
import type { StoryOptions } from '../../api/stories';

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  isPending: false,
  family: undefined as { children: Array<{ child_user_id: string; child_nickname: string; birth_year?: number }> } | undefined,
  options: undefined as StoryOptions | undefined,
}));
vi.mock('../../api', () => ({
  // Like react-query: a query that isn't enabled has no data.
  useFamilyChildren: (enabled: boolean) => ({ data: enabled ? mocks.family : undefined }),
  useStoryOptions: (enabled: boolean) => ({ data: enabled ? mocks.options : undefined }),
  useGenerateStory: () => ({ mutate: mocks.mutate, isPending: mocks.isPending }),
}));

const OPTIONS: StoryOptions = {
  age_groups: [
    { id: '4-5', min_age: 4, max_age: 5, chapters: 5 },
    { id: '6-7', min_age: 6, max_age: 7, chapters: 7 },
    { id: '8-9', min_age: 8, max_age: 9, chapters: 10 },
  ],
  chapter_counts: [5, 7, 10],
  default_age_group: '6-7',
  guest: { age_group: '6-7', chapters: 5 },
};
const YEAR = new Date().getFullYear();

const submit = () => screen.getByRole('button', { name: t('creation.submit') });
const freeText = () => screen.getByPlaceholderText(t('creation.freeText'));
// The grid button is the last match: the mobile dropdown trigger repeats the chosen track's label.
const track = (id: string) => screen.getAllByRole('button', { name: t(`creation.tracks.${id}`) }).at(-1)!;

const loggedIn = { isLoggedIn: true, userId: 'u-1' };
const lengthChip = (count: number) => screen.getByRole('button', { name: t('creation.length.chapters', { chapters: count }) });
/** The general story's group beside the child picker; it opens the age picker (27). */
const ageButton = (group: string) => screen.queryByRole('button', { name: t('creation.age.group', { group }) });
const ageSheet = () => screen.queryByRole('dialog', { name: t('creation.age.sheetTitle') });
const ageRadio = (group: string) => screen.getByRole('radio', { name: t('creation.age.group', { group }) });
const placeholder = t('creation.selectChildPlaceholder', 'ללא שיוך לילד ספציפי');
const recommended = (group: string, chapters: number) => t('creation.length.recommended', { group, chapters });
/** Opens the child picker, shown as `from` (none chosen yet: its placeholder), and picks `name`. */
const pickChild = (name: string, from = t('creation.selectChildPlaceholder', 'ללא שיוך לילד ספציפי')) => {
  fireEvent.click(screen.getByRole('button', { name: from }));
  fireEvent.click(screen.getAllByRole('button', { name }).at(-1)!);
};
const sentBrief = () => mocks.mutate.mock.calls.at(-1)![0].story_brief;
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
  return renderPage(<CreationPage />, { path: '/create', auth, withToaster: true });
}

const auth = supabase.auth;

describe('Creation', () => {
  beforeEach(() => {
    mocks.mutate.mockReset();
    mocks.isPending = false;
    mocks.family = undefined;
    mocks.options = undefined;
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
    mocks.family = { children: [{ child_user_id: 'c1', child_nickname: 'נועה' }] };
    renderCreation();
    expect(screen.getByRole('link', { name: t('creation.signupHintAction') })).toHaveAttribute('href', '/register');
    expect(screen.queryByText(t('creation.forWhom'))).not.toBeInTheDocument();
  });

  it('a logged in parent with children picks a child, and the story is sent for that child', () => {
    mocks.family = { children: [{ child_user_id: 'c1', child_nickname: 'נועה' }, { child_user_id: 'c2', child_nickname: 'איתי' }] };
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
    mocks.family = { children: [] };
    renderCreation(loggedIn);
    expect(screen.queryByText(t('creation.forWhom'))).not.toBeInTheDocument();
  });

  describe('the story length (GEN 3.1, 3.2)', () => {
    beforeEach(() => {
      mocks.options = OPTIONS;
      mocks.family = { children: [
        { child_user_id: 'c1', child_nickname: 'נועה', birth_year: YEAR - 4 },
        { child_user_id: 'c2', child_nickname: 'איתי', birth_year: YEAR - 8 },
      ] };
    });

    it("choosing a child selects the child's length and shows the recommendation", () => {
      renderCreation(loggedIn);
      pickChild('איתי');
      expect(lengthChip(10)).toHaveAttribute('aria-pressed', 'true');
      expect(lengthChip(5)).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByText(recommended('8-9', 10))).toBeInTheDocument();
      // A child's group comes from the birth year: no group to choose.
      for (const group of OPTIONS.age_groups) expect(ageButton(group.id)).not.toBeInTheDocument();
      fireEvent.click(track('anger'));
      fireEvent.click(submit());
      expect(sentBrief()).toEqual({ selected_tags: ['anger'], incident_description: null, created_for: 'c2', age_group: null, chapter_count: 10 });
    });

    it('the parent can pick another length', () => {
      renderCreation(loggedIn);
      pickChild('נועה');
      fireEvent.click(lengthChip(7));
      expect(lengthChip(7)).toHaveAttribute('aria-pressed', 'true');
      // The recommendation stays the group's.
      expect(screen.getByText(recommended('4-5', 5))).toBeInTheDocument();
      fireEvent.click(track('anger'));
      fireEvent.click(submit());
      expect(sentBrief()).toMatchObject({ created_for: 'c1', chapter_count: 7 });
    });

    it('choosing another child selects that child\u2019s length again', () => {
      renderCreation(loggedIn);
      pickChild('נועה');
      fireEvent.click(lengthChip(7));
      pickChild('איתי', 'נועה');
      expect(lengthChip(10)).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(lengthChip(7));
      pickChild('נועה', 'איתי');
      expect(lengthChip(5)).toHaveAttribute('aria-pressed', 'true');
    });

    it("a general story's group starts at the family's average age and is chosen on 27", () => {
      renderCreation(loggedIn);
      // Ages 4 and 8: an average of 6.
      expect(ageButton('6-7')).toBeInTheDocument();
      expect(lengthChip(7)).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(lengthChip(10));
      fireEvent.click(ageButton('6-7')!);
      expect(ageSheet()).toBeInTheDocument();
      expect(screen.getByText(t('creation.age.fromFamily'))).toBeInTheDocument();
      expect(ageRadio('6-7')).toBeChecked();
      // 6-7 is 7 chapters, and 10 are chosen now.
      expect(screen.getByText(t('creation.age.lengthWillChange', { chapters: 7 }))).toBeInTheDocument();
      fireEvent.click(ageRadio('4-5'));
      expect(screen.getByText(t('creation.age.lengthWillChange', { chapters: 5 }))).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: t('creation.age.confirm') }));
      expect(ageSheet()).not.toBeInTheDocument();
      expect(ageButton('4-5')).toBeInTheDocument();
      expect(lengthChip(5)).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText(recommended('4-5', 5))).toBeInTheDocument();
      fireEvent.click(track('anger'));
      fireEvent.click(submit());
      expect(sentBrief()).toMatchObject({ created_for: null, age_group: '4-5', chapter_count: 5 });
    });

    it('closing 27 without אישור keeps the earlier group and length', () => {
      renderCreation(loggedIn);
      fireEvent.click(lengthChip(10));
      fireEvent.click(ageButton('6-7')!);
      fireEvent.click(ageRadio('8-9'));
      // The line shows only when the length would change: 8-9 is 10, as chosen.
      expect(screen.queryByText(t('creation.age.lengthWillChange', { chapters: 10 }))).not.toBeInTheDocument();
      fireEvent.keyDown(ageSheet()!, { key: 'Escape' });
      expect(ageSheet()).not.toBeInTheDocument();
      expect(ageButton('6-7')).toBeInTheDocument();
      expect(lengthChip(10)).toHaveAttribute('aria-pressed', 'true');
    });

    it('choosing the general story in the picker opens 27', () => {
      renderCreation(loggedIn);
      pickChild('נועה');
      expect(ageSheet()).not.toBeInTheDocument();
      pickChild(placeholder, 'נועה');
      expect(ageSheet()).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: t('creation.age.confirm') }));
      expect(ageButton('6-7')).toBeInTheDocument();
      expect(lengthChip(7)).toHaveAttribute('aria-pressed', 'true');
    });

    it('with no children, a general story starts at the default group, with no family line', () => {
      mocks.family = { children: [] };
      renderCreation(loggedIn);
      expect(screen.getByText(t('creation.age.title'))).toBeInTheDocument();
      expect(lengthChip(7)).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(ageButton('6-7')!);
      expect(ageSheet()).toBeInTheDocument();
      expect(screen.queryByText(t('creation.age.fromFamily'))).not.toBeInTheDocument();
    });

    it('a guest chooses no length: the server gives the guest length', async () => {
      renderCreation();
      expect(screen.queryByText(t('creation.length.title'))).not.toBeInTheDocument();
      fireEvent.click(track('anger'));
      fireEvent.click(submit());
      await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
      expect(sentBrief()).not.toHaveProperty('chapter_count');
    });

    it("when the choices couldn't be loaded, no length shows and none is sent", () => {
      mocks.options = undefined;
      renderCreation(loggedIn);
      expect(screen.queryByText(t('creation.length.title'))).not.toBeInTheDocument();
      fireEvent.click(track('anger'));
      fireEvent.click(submit());
      expect(sentBrief()).not.toHaveProperty('chapter_count');
    });
  });

  it('sends the chosen track with nulls for the missing fields', async () => {
    renderCreation();
    fireEvent.click(track('startle'));
    fireEvent.click(submit());
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledWith(
      { user_id: null, story_brief: { selected_tags: ['startle'], incident_description: null, created_for: null } },
      expect.anything(),
    ));
  });

  describe('the anonymous sign-in on a guest’s first story (GEN 2.2, REG-LCK3)', () => {
    it('a visitor with no session signs in with a CAPTCHA first, then the story is made', async () => {
      renderCreation();
      fireEvent.click(track('anger'));
      fireEvent.click(submit());
      await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
      // No site key in tests, so the token is undefined; the call still carries the option.
      expect(auth.signInAnonymously).toHaveBeenCalledWith({ options: { captchaToken: undefined } });
      expect(auth.signInAnonymously.mock.invocationCallOrder[0]).toBeLessThan(mocks.mutate.mock.invocationCallOrder[0]);
    });

    it('a guest who already has a session keeps it', async () => {
      auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'g-1', is_anonymous: true } } }, error: null });
      renderCreation();
      fireEvent.click(track('anger'));
      fireEvent.click(submit());
      await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
      expect(auth.signInAnonymously).not.toHaveBeenCalled();
    });

    it('a signed-in parent never gets an anonymous session', () => {
      renderCreation(loggedIn);
      fireEvent.click(track('anger'));
      fireEvent.click(submit());
      expect(mocks.mutate).toHaveBeenCalled();
      expect(auth.getSession).not.toHaveBeenCalled();
      expect(auth.signInAnonymously).not.toHaveBeenCalled();
    });

    it('a refused CAPTCHA shows E-04 and makes no story', async () => {
      auth.signInAnonymously.mockResolvedValue({ data: {}, error: new AuthApiError('failed', 400, 'captcha_failed') });
      renderCreation();
      fireEvent.click(track('anger'));
      fireEvent.click(submit());
      expect(await screen.findByText(t(errorKey('E04')))).toBeInTheDocument();
      expect(auth.signInAnonymously).toHaveBeenCalledTimes(2);
      expect(mocks.mutate).not.toHaveBeenCalled();
      expect(submit()).toBeEnabled();
    });

    it('holds the button while the sign-in runs', async () => {
      let answer!: (value: unknown) => void;
      auth.signInAnonymously.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
      renderCreation();
      fireEvent.click(track('anger'));
      fireEvent.click(submit());
      await waitFor(() => expect(submit()).toBeDisabled());
      answer({ data: { session: null, user: null }, error: null });
      await waitFor(() => expect(mocks.mutate).toHaveBeenCalledOnce());
    });
  });

  it('on success opens the preview of the new story', () => {
    const story = { story_id: 's-9', title: 'הציפור האמיצה' };
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess({ story, user: { user_id: 'u-1' } }));
    renderCreation(loggedIn);
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    const location = screen.getByTestId('location');
    expect(location).toHaveTextContent('/preview/s-9');
    expect(JSON.parse(location.dataset.state!)).toEqual({ story });
    expect(localStorage.getItem('user_id')).toBeNull();
  });

  it('a guest without an id keeps the id the server created, in the guest slot', async () => {
    sessionStorage.setItem('guest_mode', 'true');
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess({ story: { story_id: 's-1' }, user: { user_id: 'g-7' } }));
    const authChanged = vi.fn();
    window.addEventListener('auth_changed', authChanged);
    renderCreation();
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
    window.removeEventListener('auth_changed', authChanged);
    expect(localStorage.getItem('user_id')).toBe('g-7');
    expect(sessionStorage.getItem('guest_user_id')).toBe('g-7');
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
    expect(authChanged).toHaveBeenCalled();
  });

  it('a visitor outside guest mode becomes a guest, never a signed-in parent', async () => {
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess({ story: { story_id: 's-1' }, user: { user_id: 'n-3' } }));
    renderCreation();
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
    expect(sessionStorage.getItem('guest_mode')).toBe('true');
    expect(sessionStorage.getItem('guest_user_id')).toBe('n-3');
  });

  it('a signed in user never takes over an id from the response', () => {
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess({ story: { story_id: 's-1' }, user: { user_id: 'other' } }));
    renderCreation(loggedIn);
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    expect(localStorage.getItem('user_id')).toBeNull();
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
  });

  it('a blocked brief shows the safety message and crisis lines and stays on the page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.mutate.mockImplementation((_p, { onError }) => onError({ response: { data: blockedResponse } }));
    renderCreation();
    fireEvent.change(freeText(), { target: { value: 'טקסט' } });
    fireEvent.click(submit());
    expect(await screen.findByRole('heading', { name: blockedResponse.validation.message })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1201' })).toHaveAttribute('href', 'tel:1201');
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'הבנתי, תודה' }));
    expect(screen.queryByText(blockedResponse.validation.message)).not.toBeInTheDocument();
    expect(freeText()).toHaveValue('טקסט');
  });

  it('any other failure shows no safety message and stays on the page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.mutate.mockImplementation((_p, { onError }) => onError({ response: { status: 500, data: {} } }));
    renderCreation();
    fireEvent.click(track('anger'));
    fireEvent.click(submit());
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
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
