import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import MainPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { deviceStore } from '../../lib/deviceStore';

type Callbacks = { onSuccess?: () => void; onError?: (error: unknown) => void };

const mocks = vi.hoisted(() => ({
  useLibraryStories: vi.fn(),
  useFamilyChildren: vi.fn(),
  move: vi.fn(),
  save: vi.fn(),
}));
vi.mock('../../api', () => ({
  useLibraryStories: mocks.useLibraryStories,
  useFamilyChildren: mocks.useFamilyChildren,
  useUpdateStory: () => ({ mutate: mocks.move, isPending: false }),
  useSaveStory: () => ({ mutate: mocks.save, isPending: false }),
  familyChildrenQuery: {
    queryKey: ['familyChildren'],
    queryFn: () => Promise.resolve(mocks.useFamilyChildren().data),
  },
}));

const story = (n: number, cover?: string, created_for: string | null = null) => ({
  story_id: `s-${n}`,
  title: `סיפור ${n}`,
  created_at: '2026-12-01T10:00:00Z',
  created_for,
  cover_image_url: cover,
  read_count: 0,
  last_read_at: null,
});
const ready = (n: number) => ({ ...story(n), expires_at: '2026-12-30T10:00:00Z', edits_left: null });
const list = (stories: unknown[], readyOnes: unknown[] = []) => ({ data: { stories, ready: readyOnes } });
const family = (children: unknown[]) => ({ data: { children }, isSuccess: true });
const child = (id: string, avatar_id: string) => ({
  child_user_id: id,
  child_nickname: id,
  birth_year: 2020,
  gender: null,
  avatar_id,
  interests: [],
});

function renderMain() {
  return renderPage(<MainPage />, { auth: { isLoggedIn: true, userId: 'u-1' }, withToaster: true });
}
const libraryCard = () => screen.getByRole('link', { name: new RegExp(t('main.library.title')) });
const accountCard = () => screen.getByRole('link', { name: new RegExp(t('main.account.title')) });

describe('MainPage (18)', () => {
  beforeEach(() => {
    mocks.useLibraryStories.mockReset().mockReturnValue(list([story(1), story(2)]));
    mocks.useFamilyChildren.mockReset().mockReturnValue(family([child('c1', 'lion')]));
    mocks.move.mockReset();
    mocks.save.mockReset();
  });

  it('shows the question as the focused heading', () => {
    renderMain();
    const heading = screen.getByRole('heading', { level: 1, name: t('main.title') });
    expect(heading).toHaveFocus();
  });

  it("asks for the current user's stories", () => {
    renderMain();
    expect(mocks.useLibraryStories).toHaveBeenCalledWith('u-1');
  });

  it.each([
    [t('main.create.title'), '/create'],
    [t('main.library.title'), '/library'],
    [t('main.account.title'), '/account'],
  ])('%s opens %s', (name, path) => {
    renderMain();
    fireEvent.click(screen.getByRole('link', { name: new RegExp(name) }));
    expect(screen.getByTestId('location')).toHaveTextContent(path);
  });

  it('counts the saved stories on the library card', () => {
    renderMain();
    expect(libraryCard()).toHaveTextContent(t('main.library.count', { count: 2 }));
  });

  it('says "one story" for a single story', () => {
    mocks.useLibraryStories.mockReturnValue(list([story(1)]));
    renderMain();
    expect(libraryCard()).toHaveTextContent('סיפור אחד');
  });

  it('says the library is empty when there are no stories', () => {
    mocks.useLibraryStories.mockReturnValue(list([]));
    renderMain();
    expect(libraryCard()).toHaveTextContent('עוד אין סיפורים');
    expect(libraryCard().querySelectorAll('[dir="ltr"]')).toHaveLength(0);
  });

  it('shows the library card without counts when the list failed or is loading', () => {
    mocks.useLibraryStories.mockReturnValue({ data: undefined, isError: true });
    renderMain();
    expect(libraryCard()).toHaveTextContent(t('main.library.title'));
    expect(libraryCard()).not.toHaveTextContent('סיפור');
  });

  it('shows up to three covers, newest first, and the gradient when a story has none', () => {
    mocks.useLibraryStories.mockReturnValue(
      list([story(1, 'https://cdn.example/1.png'), story(2), story(3), story(4, 'https://cdn.example/4.png')]),
    );
    renderMain();
    const covers = libraryCard().querySelector('[dir="ltr"]')!.children;
    expect(covers).toHaveLength(3);
    expect(covers[0]).toHaveAttribute('src', 'https://cdn.example/1.png');
    expect(covers[1].tagName).toBe('SPAN');
  });

  it('swaps a cover that fails to load for its gradient', () => {
    mocks.useLibraryStories.mockReturnValue(list([story(1, 'https://cdn.example/broken.png')]));
    renderMain();
    const cover = libraryCard().querySelector('img')!;
    fireEvent.error(cover);
    expect(libraryCard().querySelector('img')).toBeNull();
  });

  it('shows up to three children figures on the account card', () => {
    mocks.useFamilyChildren.mockReturnValue(
      family([child('c1', 'lion'), child('c2', 'dolphin'), child('c3', 'fox'), child('c4', 'owl')]),
    );
    renderMain();
    expect(accountCard()).toHaveTextContent('🦁🐬🦊');
    expect(accountCard()).not.toHaveTextContent('🦉');
  });

  it('shows no figures when the children list failed', () => {
    mocks.useFamilyChildren.mockReturnValue({ data: undefined, isError: true });
    renderMain();
    expect(accountCard()).toHaveTextContent(t('main.account.subtitle'));
    expect(accountCard()).not.toHaveTextContent('🦁');
  });

  it('adds the stories ready to read to the line', () => {
    mocks.useLibraryStories.mockReturnValue(list([story(1), story(2)], [ready(3)]));
    renderMain();
    expect(libraryCard()).toHaveTextContent(
      `${t('main.library.count', { count: 2 })} · ${t('main.library.ready', { count: 1 })}`,
    );
  });

  it('shows only the ready count when nothing is saved yet', () => {
    mocks.useLibraryStories.mockReturnValue(list([], [ready(3), ready(4)]));
    renderMain();
    expect(libraryCard()).toHaveTextContent(t('main.library.ready', { count: 2 }));
    expect(libraryCard()).not.toHaveTextContent(t('main.library.empty'));
  });

  describe('after a guest saved and then registered or logged in (LIB 2.3)', () => {
    const lastMove = () => mocks.move.mock.calls.at(-1) as [unknown, Callbacks];

    it('asks which shelf the moved story belongs on, and moves it', async () => {
      deviceStore.setSaveIntent('s-2');
      renderMain();
      expect(await screen.findByRole('dialog', { name: t('library.picker.saveTitle') })).toHaveTextContent('סיפור 2');
      expect(deviceStore.getSaveIntent()).toBeNull();
      fireEvent.click(screen.getByLabelText(new RegExp(t('library.shelf.childTitle', { name: 'c1' }))));
      fireEvent.click(screen.getByRole('button', { name: t('library.picker.save') }));
      expect(lastMove()[0]).toEqual({ storyId: 's-2', changes: { created_for: 'c1' } });
      act(() => lastMove()[1].onSuccess?.());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(await screen.findByText(t('library.toast.savedToChild', { name: 'c1' }))).toBeInTheDocument();
    });

    it('the general shelf needs no call: the story is there already', async () => {
      deviceStore.setSaveIntent('s-2');
      renderMain();
      await screen.findByRole('dialog');
      fireEvent.click(screen.getByLabelText(new RegExp(t('library.shelf.generalTitle'))));
      fireEvent.click(screen.getByRole('button', { name: t('library.picker.save') }));
      expect(mocks.move).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(await screen.findByText(t('library.toast.savedToGeneral'))).toBeInTheDocument();
    });

    it('a failed move says so and closes (E-53)', async () => {
      deviceStore.setSaveIntent('s-2');
      renderMain();
      await screen.findByRole('dialog');
      fireEvent.click(screen.getByLabelText(new RegExp(t('library.shelf.childTitle', { name: 'c1' }))));
      fireEvent.click(screen.getByRole('button', { name: t('library.picker.save') }));
      act(() => lastMove()[1].onError?.({ response: { status: 500 } }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(await screen.findByText(t('library.errors.E53'))).toBeInTheDocument();
    });

    it('closing the question leaves the story on the general shelf', async () => {
      deviceStore.setSaveIntent('s-2');
      renderMain();
      await screen.findByRole('dialog');
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mocks.move).not.toHaveBeenCalled();
    });

    it('does not ask a family with no children', () => {
      mocks.useFamilyChildren.mockReturnValue(family([]));
      deviceStore.setSaveIntent('s-2');
      renderMain();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(deviceStore.getSaveIntent()).toBeNull();
    });

    it('does not ask about a story that already has a shelf', () => {
      mocks.useLibraryStories.mockReturnValue(list([story(1), story(2, undefined, 'c1')]));
      deviceStore.setSaveIntent('s-2');
      renderMain();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('waits for the list before deciding, and keeps the wish until then', () => {
      mocks.useLibraryStories.mockReturnValue({ data: undefined });
      deviceStore.setSaveIntent('s-2');
      renderMain();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(deviceStore.getSaveIntent()).toBe('s-2');
    });

    it('a story still ready to read takes the save flow', async () => {
      mocks.useLibraryStories.mockReturnValue(list([story(1)], [{ ...ready(5), created_for: 'c1' }]));
      deviceStore.setSaveIntent('s-5');
      renderMain();
      await waitFor(() => expect(mocks.save).toHaveBeenCalled());
      expect(mocks.save.mock.calls[0][0]).toEqual({ storyId: 's-5', createdFor: undefined });
      expect(mocks.move).not.toHaveBeenCalled();
    });
  });
});
