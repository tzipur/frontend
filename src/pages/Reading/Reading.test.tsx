import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import ReadingPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { deviceStore } from '../../lib/deviceStore';

type Callbacks = { onSuccess?: (answer: unknown) => void; onError?: (error: unknown) => void };

const mocks = vi.hoisted(() => ({
  useStory: vi.fn(),
  countRead: vi.fn(),
  save: vi.fn(),
  children: { children: [] as unknown[] },
}));
vi.mock('../../api', () => ({
  useStory: mocks.useStory,
  useCountRead: () => ({ mutate: mocks.countRead }),
  useSaveStory: () => ({ mutate: mocks.save, isPending: false }),
  useFamilyChildren: (enabled: boolean) =>
    enabled ? { data: mocks.children, isSuccess: true } : { data: undefined, isSuccess: false },
  familyChildrenQuery: { queryKey: ['familyChildren'], queryFn: () => Promise.resolve(mocks.children) },
}));

const words = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `מילה${from + i}`).join(' ');

// Pages: 1 chapter title, 2-3 its 25 words in pages of 20, 4 untitled chapter, 5 its text, 6 the end.
const story = {
  story_id: 's-1',
  title: 'הציפור האמיצה',
  cover_image_url: 'https://cdn.example/cover.png',
  coaching_tip: 'דברו עם הילד על הפחד',
  chapters: [
    { chapter_num: 1, chapter_name: 'יציאה לדרך', text: words(1, 25) },
    { chapter_num: 2, text: 'סוף טוב' },
  ],
};

/** The previous and next arrows, found by their names. */
const arrows = () => ({
  prev: screen.getByRole('button', { name: t('reading.prevPage') }),
  next: screen.getByRole('button', { name: t('reading.nextPage') }),
});

function renderReading(state: unknown = { story }, auth = {}) {
  return renderPage(<ReadingPage />, { path: '/read/:storyId', url: '/read/s-1', state, auth, withToaster: true });
}

function goForward(times: number) {
  for (let i = 0; i < times; i++) fireEvent.click(arrows().next);
}

describe('Reading', () => {
  beforeEach(() => {
    mocks.useStory.mockReset().mockReturnValue({ data: undefined, isLoading: false });
    mocks.countRead.mockReset();
    mocks.save.mockReset();
    mocks.children = { children: [] };
  });

  it('opens on the first chapter title with the story title and cover', () => {
    renderReading();
    expect(screen.getByRole('heading', { level: 1, name: story.title })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Story Illustration' })).toHaveAttribute('src', story.cover_image_url);
    expect(screen.getByRole('heading', { level: 2, name: 'יציאה לדרך' })).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(mocks.useStory).toHaveBeenCalledWith(null);
  });

  it('the previous arrow is disabled on the first page', () => {
    renderReading();
    expect(arrows().prev).toBeDisabled();
    expect(arrows().next).toBeEnabled();
  });

  it('writes הקודם and הבא above the page arrows (mockup 34)', () => {
    renderReading();
    expect(arrows().prev).toHaveTextContent(t('reading.prev'));
    expect(arrows().next).toHaveTextContent(t('reading.next'));
    // The arrows stay, under their words.
    for (const arrow of [arrows().prev, arrows().next]) {
      expect(arrow.firstElementChild).toHaveTextContent(/\S/);
      expect(arrow.lastElementChild?.tagName.toLowerCase()).toBe('svg');
    }
  });

  it('splits a chapter into pages of 20 words', () => {
    renderReading();
    goForward(1);
    expect(screen.getByText(words(1, 20))).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    goForward(1);
    expect(screen.getByText(words(21, 25))).toBeInTheDocument();
  });

  it('a chapter without a name gets a numbered title page', () => {
    renderReading();
    goForward(3);
    expect(screen.getByRole('heading', { level: 2, name: 'פרק מספר 2' })).toBeInTheDocument();
    goForward(1);
    expect(screen.getByText('סוף טוב')).toBeInTheDocument();
  });

  it('the previous arrow goes back one page', () => {
    renderReading();
    goForward(2);
    fireEvent.click(arrows().prev);
    expect(screen.getByText(words(1, 20))).toBeInTheDocument();
    expect(arrows().prev).toBeEnabled();
  });

  it('ends on the end page with the coaching tip', () => {
    renderReading();
    goForward(5);
    expect(screen.getByRole('heading', { name: t('reading.end.title') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('reading.end.coachingTitle') })).toBeInTheDocument();
    expect(screen.getByText(story.coaching_tip)).toBeInTheDocument();
  });

  it('the end page has no coaching tip when the story has none', () => {
    renderReading({ story: { ...story, coaching_tip: undefined } });
    goForward(5);
    expect(screen.getByRole('heading', { name: t('reading.end.title') })).toBeInTheDocument();
    expect(screen.queryByText(t('reading.end.coachingTitle'))).not.toBeInTheDocument();
  });

  it('read again returns to the first page', () => {
    renderReading();
    goForward(5);
    fireEvent.click(screen.getByRole('button', { name: t('reading.end.readAgain') }));
    expect(screen.getByRole('heading', { level: 2, name: 'יציאה לדרך' })).toBeInTheDocument();
    expect(arrows().prev).toBeDisabled();
  });

  it('the back button on the end page returns to the last text page', () => {
    renderReading();
    goForward(5);
    fireEvent.click(screen.getByRole('button', { name: t('reading.prevPage') }));
    expect(screen.getByText('סוף טוב')).toBeInTheDocument();
  });

  describe('saving (LIB 2.3)', () => {
    const child = (id: string, nickname: string) => ({
      child_user_id: id, child_nickname: nickname, birth_year: 2020, gender: null, avatar_id: 'lion', interests: [],
    });
    const registered = { isLoggedIn: true, userId: 'u-1' };
    const saveButton = () => screen.getByRole('button', { name: new RegExp(t('reading.end.save')) });
    /** The last save call: its payload and its callbacks. */
    const lastSave = () => mocks.save.mock.calls.at(-1) as [unknown, Callbacks];

    it('a guest keeps the wish on the device and goes to register', () => {
      renderReading();
      goForward(5);
      fireEvent.click(saveButton());
      expect(screen.getByTestId('location')).toHaveTextContent('/register');
      expect(deviceStore.getSaveIntent()).toBe('s-1');
      expect(mocks.save).not.toHaveBeenCalled();
    });

    it('a visitor on a device that had an account goes to login', () => {
      deviceStore.setKnownUser();
      renderReading();
      goForward(5);
      fireEvent.click(saveButton());
      expect(screen.getByTestId('location')).toHaveTextContent('/login');
    });

    it('a guest sees no shelf line', () => {
      renderReading();
      goForward(5);
      expect(saveButton()).toHaveTextContent(new RegExp(`^${t('reading.end.save')}$`));
    });

    it("a story made for a child saves to that child's shelf without asking", async () => {
      mocks.children = { children: [child('c1', 'נועה')] };
      renderReading({ story: { ...story, created_for: 'c1' } }, registered);
      goForward(5);
      expect(saveButton()).toHaveTextContent(t('reading.end.toChild', { name: 'נועה' }));
      fireEvent.click(saveButton());
      await waitFor(() => expect(mocks.save).toHaveBeenCalled());
      expect(lastSave()[0]).toEqual({ storyId: 's-1', createdFor: undefined });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      act(() => lastSave()[1].onSuccess?.({ message: 'ok', story_id: 's-1', created_for: 'c1' }));
      expect(screen.getByText(t('reading.end.saved'))).toHaveAttribute('role', 'status');
      expect(await screen.findByText(t('library.toast.savedToChild', { name: 'נועה' }))).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: new RegExp(t('reading.end.save')) })).not.toBeInTheDocument();
    });

    it('a family with no children saves to the general shelf', async () => {
      renderReading({ story }, registered);
      goForward(5);
      expect(saveButton()).toHaveTextContent(t('reading.end.toGeneral'));
      fireEvent.click(saveButton());
      await waitFor(() => expect(mocks.save).toHaveBeenCalled());
      expect(lastSave()[0]).toEqual({ storyId: 's-1', createdFor: undefined });
    });

    it('a story for no child, in a family with children, asks which shelf', async () => {
      mocks.children = { children: [child('c1', 'נועה'), child('c2', 'יואב')] };
      renderReading({ story }, registered);
      goForward(5);
      expect(saveButton()).toHaveTextContent(new RegExp(`^${t('reading.end.save')}$`));
      fireEvent.click(saveButton());
      const dialog = await screen.findByRole('dialog', { name: t('library.picker.saveTitle') });
      expect(dialog).toBeInTheDocument();
      fireEvent.click(screen.getByLabelText(new RegExp(t('library.shelf.childTitle', { name: 'יואב' }))));
      fireEvent.click(screen.getByRole('button', { name: t('library.picker.save') }));
      expect(lastSave()[0]).toEqual({ storyId: 's-1', createdFor: 'c2' });
    });

    it('a saved story has no save button', () => {
      renderReading({ story: { ...story, status: 'approved' } }, registered);
      goForward(5);
      expect(screen.queryByRole('button', { name: new RegExp(t('reading.end.save')) })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: t('reading.end.readAgain') })).toBeInTheDocument();
    });

    it('a full library says so (E-59)', async () => {
      renderReading({ story }, registered);
      goForward(5);
      fireEvent.click(saveButton());
      await waitFor(() => expect(mocks.save).toHaveBeenCalled());
      act(() => lastSave()[1].onError?.({ response: { status: 409, data: { detail: 'library_full' } } }));
      expect(await screen.findByText(t('library.errors.E59'))).toBeInTheDocument();
      expect(saveButton()).toBeEnabled();
    });

    it('a server error offers a retry that saves again (E-51)', async () => {
      renderReading({ story }, registered);
      goForward(5);
      fireEvent.click(saveButton());
      await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
      act(() => lastSave()[1].onError?.({ response: { status: 500 } }));
      fireEvent.click(await screen.findByRole('button', { name: t('register.retry') }));
      expect(mocks.save).toHaveBeenCalledTimes(2);
    });

    it('a story that is gone leaves for the main page (E-52)', async () => {
      renderReading({ story }, registered);
      goForward(5);
      fireEvent.click(saveButton());
      await waitFor(() => expect(mocks.save).toHaveBeenCalled());
      act(() => lastSave()[1].onError?.({ response: { status: 404 } }));
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
    });

    it('a lost session signs out the app-wide way', async () => {
      const authError = vi.fn();
      window.addEventListener('auth_error', authError);
      renderReading({ story }, registered);
      goForward(5);
      fireEvent.click(saveButton());
      await waitFor(() => expect(mocks.save).toHaveBeenCalled());
      act(() => lastSave()[1].onError?.({ response: { status: 401 } }));
      expect(authError).toHaveBeenCalledTimes(1);
      window.removeEventListener('auth_error', authError);
    });
  });

  it('counts one read per opening when the end page is reached (LIB 4.6)', () => {
    renderReading();
    expect(mocks.countRead).not.toHaveBeenCalled();
    goForward(5);
    expect(mocks.countRead).toHaveBeenCalledWith('s-1');
    fireEvent.click(screen.getByRole('button', { name: t('reading.prevPage') }));
    goForward(1);
    expect(mocks.countRead).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: t('reading.end.readAgain') }));
    goForward(5);
    expect(mocks.countRead).toHaveBeenCalledTimes(2);
  });

  it("a new story starts for the same child", () => {
    renderReading({ story: { ...story, created_for: 'c1' } });
    goForward(5);
    fireEvent.click(screen.getByRole('button', { name: t('reading.end.create') }));
    expect(screen.getByTestId('location')).toHaveTextContent('/create');
    expect(screen.getByTestId('location')).toHaveAttribute('data-state', JSON.stringify({ childId: 'c1' }));
  });

  it('fetches the story by its id when opened directly', () => {
    mocks.useStory.mockReturnValue({ data: story, isLoading: false });
    renderReading(null);
    expect(mocks.useStory).toHaveBeenCalledWith('s-1');
    expect(screen.getByRole('heading', { level: 1, name: story.title })).toBeInTheDocument();
  });

  it('shows a spinner, not "not found", while the story is being fetched', () => {
    mocks.useStory.mockReturnValue({ data: undefined, isLoading: true });
    renderReading(null);
    expect(screen.getByRole('status')).toHaveTextContent(t('reading.loading'));
    expect(screen.queryByText(t('reading.notFound'))).not.toBeInTheDocument();
  });

  it('shows not found with a way home when there is no story', () => {
    renderReading(null);
    expect(screen.getByRole('heading', { name: t('reading.notFound') })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('reading.backHome') })).toHaveAttribute('href', '/');
  });

  it('falls back to the placeholder when the cover fails to load', () => {
    renderReading();
    fireEvent.error(screen.getByRole('img', { name: 'Story Illustration' }));
    expect(screen.queryByRole('img', { name: 'Story Illustration' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: story.title })).toBeInTheDocument();
  });

  // LIB 2.5: links are signed for an hour. A failed picture fetches the story
  // once for fresh links; a second failure shows the placeholder.
  it('a failed cover fetches the story, and shows its fresh link', () => {
    const fresh = { ...story, cover_image_url: 'https://cdn.example/fresh.png' };
    mocks.useStory.mockImplementation((id: string | null) =>
      ({ data: id ? fresh : undefined, isLoading: false }));
    renderReading();
    expect(mocks.useStory).toHaveBeenLastCalledWith(null);   // the handed-over story is read as is

    fireEvent.error(screen.getByRole('img', { name: 'Story Illustration' }));

    expect(mocks.useStory).toHaveBeenLastCalledWith('s-1');
    expect(screen.getByRole('img', { name: 'Story Illustration' })).toHaveAttribute('src', fresh.cover_image_url);

    fireEvent.error(screen.getByRole('img', { name: 'Story Illustration' }));
    expect(screen.queryByRole('img', { name: 'Story Illustration' })).not.toBeInTheDocument();
  });

  it('each chapter picture gets its own retry', () => {
    const pictured = {
      ...story,
      chapters: [
        { ...story.chapters[0], image_url: 'https://cdn.example/ch1.png' },
        { ...story.chapters[1], image_url: 'https://cdn.example/ch2.png' },
      ],
    };
    mocks.useStory.mockImplementation((id: string | null) =>
      ({ data: id ? pictured : undefined, isLoading: false }));
    const { container } = renderReading({ story: pictured });

    // The fresh fetch brings the same broken link: the title shows alone.
    fireEvent.error(container.querySelector('img[src="https://cdn.example/ch1.png"]')!);
    expect(container.querySelector('img[src="https://cdn.example/ch1.png"]')).toBeNull();

    goForward(3);
    expect(container.querySelector('img[src="https://cdn.example/ch2.png"]')).not.toBeNull();
  });

  it('shows the placeholder when the story has no cover', () => {
    renderReading({ story: { ...story, cover_image_url: undefined } });
    expect(screen.queryByRole('img', { name: 'Story Illustration' })).not.toBeInTheDocument();
  });

  it('a story without chapters goes straight to the end page', () => {
    renderReading({ story: { ...story, chapters: [] } });
    expect(screen.getByRole('heading', { name: t('reading.end.title') })).toBeInTheDocument();
  });
});
