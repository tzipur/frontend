import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import ShelfPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { resetLibraryViews } from '../../lib/useLibraryView';

const mocks = vi.hoisted(() => ({
  useLibraryStories: vi.fn(),
  useFamilyChildren: vi.fn(),
  update: vi.fn(),
  duplicate: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('../../api', () => ({
  useLibraryStories: mocks.useLibraryStories,
  useFamilyChildren: mocks.useFamilyChildren,
  useUpdateStory: () => ({ mutate: mocks.update, isPending: false }),
  useDuplicateStory: () => ({ mutate: mocks.duplicate, isPending: false }),
  useDeleteStory: () => ({ mutate: mocks.remove, isPending: false }),
  familyChildrenQuery: { queryKey: ['familyChildren'] },
}));

const saved = (
  id: string,
  created_for: string | null,
  read_count = 0,
  created_at = '2026-12-01T10:00:00Z',
  extra: { is_favorite?: boolean; labels?: string[]; title?: string } = {},
) => ({
  story_id: id,
  title: `סיפור ${id}`,
  created_at,
  created_for,
  cover_image_url: null,
  read_count,
  last_read_at: null,
  is_favorite: false,
  labels: [] as string[],
  ...extra,
});
const child = (id: string, nickname: string) => ({
  child_user_id: id, child_nickname: nickname, birth_year: 2020, gender: null, avatar_id: 'lion', interests: [],
});
const list = (stories: unknown[]) => ({ data: { stories, ready: [] } });
const family = (children: unknown[]) => ({ data: { children }, isSuccess: true });
const loggedIn = { isLoggedIn: true, userId: 'u-1' };

function renderShelf(shelfId: string, auth: object = loggedIn) {
  return renderPage(<ShelfPage />, { path: '/library/shelf/:shelfId', url: `/library/shelf/${shelfId}`, auth, withToaster: true });
}
const cards = () => within(screen.getAllByRole('list').at(-1)!).getAllByRole('listitem');
const readLinks = () =>
  screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/read/')).map((link) => link.getAttribute('href'));
const dialog = () => screen.getByRole('dialog');
const openActions = (title: string) => fireEvent.click(screen.getByRole('button', { name: t('library.card.actions', { title }) }));
type Callbacks = { onSuccess?: (answer?: unknown) => void; onError?: (error: unknown) => void };
const failWith = (status?: number, detail?: string) => (_vars: unknown, callbacks: Callbacks) =>
  callbacks.onError?.(status === undefined ? new Error('offline') : { response: { status, data: { detail } } });

describe('Shelf (06)', () => {
  beforeEach(() => {
    resetLibraryViews();
    mocks.useLibraryStories.mockReset().mockReturnValue(
      list([saved('s-1', 'c1', 2), saved('s-2', null, 1), saved('s-3', 'c1'), saved('s-4', 'gone')]),
    );
    mocks.useFamilyChildren.mockReset().mockReturnValue(family([child('c1', 'נועה'), child('c2', 'איתי')]));
    mocks.update.mockReset();
    mocks.duplicate.mockReset();
    mocks.remove.mockReset();
  });

  it('sends a visitor who is not signed in to the start', () => {
    renderShelf('c1', {});
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it("a child's shelf lists that child's stories, newest first, each opening the reader", () => {
    renderShelf('c1');
    expect(screen.getByRole('heading', { level: 1, name: t('library.shelf.childTitle', { name: 'נועה' }) })).toBeInTheDocument();
    const links = screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/read/'));
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/read/s-1', '/read/s-3']);
    expect(cards()[0]).toHaveTextContent(t('library.card.reads', { count: 2 }));
    expect(cards()[1]).toHaveTextContent(t('library.card.reads', { count: 0 }));
  });

  it("a child's banner starts a story for that child", () => {
    renderShelf('c1');
    fireEvent.click(screen.getByRole('link', { name: t('library.banner.createFor', { name: 'נועה' }) }));
    expect(screen.getByTestId('location')).toHaveTextContent('/create');
    expect(screen.getByTestId('location')).toHaveAttribute('data-state', JSON.stringify({ childId: 'c1' }));
  });

  it("the general shelf holds stories for no child and for children who aren't listed", () => {
    renderShelf('general');
    expect(screen.getByRole('heading', { level: 1, name: t('library.shelf.generalTitle') })).toBeInTheDocument();
    expect(cards()).toHaveLength(2);
    expect(cards()[0]).toHaveTextContent('סיפור s-2');
    expect(cards()[0]).toHaveTextContent(t('library.card.reads', { count: 1 }));
    expect(cards()[1]).toHaveTextContent('סיפור s-4');
    expect(screen.getByRole('link', { name: t('library.banner.create') })).toBeInTheDocument();
  });

  it('a card shows the date, with the year when it is not this year', () => {
    mocks.useLibraryStories.mockReturnValue(list([saved('s-1', null, 0, '2020-03-05T10:00:00Z')]));
    renderShelf('general');
    expect(cards()[0]).toHaveTextContent('2020');
  });

  it('an empty shelf says so, with nothing to search or filter', () => {
    mocks.useLibraryStories.mockReturnValue(list([]));
    renderShelf('c1');
    expect(screen.getByText(t('library.shelf.empty'))).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('library.filter.title') })).not.toBeInTheDocument();
  });

  it('a shelf whose child is no longer listed opens the library', () => {
    renderShelf('gone');
    expect(screen.getByTestId('location')).toHaveTextContent('/library');
  });

  it("a child's shelf opens the library when the children failed to load", () => {
    mocks.useFamilyChildren.mockReturnValue({ data: undefined, isError: true });
    renderShelf('c1');
    expect(screen.getByTestId('location')).toHaveTextContent('/library');
  });

  it("a child's shelf waits for the children", () => {
    mocks.useFamilyChildren.mockReturnValue({ data: undefined });
    renderShelf('c1');
    expect(screen.getByLabelText(t('library.loading'))).toBeInTheDocument();
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });

  it('a failed list says so, with a retry (E-50)', () => {
    const refetch = vi.fn();
    mocks.useLibraryStories.mockReturnValue({ data: undefined, isError: true, isFetching: false, refetch });
    renderShelf('general');
    expect(screen.getByRole('alert')).toHaveTextContent(t('library.errors.E50'));
    fireEvent.click(screen.getByRole('button', { name: t('library.retry') }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  describe('cards', () => {
    it('a card has its star and ⋯ as their own buttons, and up to two tags then +n', () => {
      mocks.useLibraryStories.mockReturnValue(
        list([saved('s-1', 'c1', 0, undefined, { is_favorite: true, labels: ['שינה', 'פחד', 'גן', 'חברים'] })]),
      );
      renderShelf('c1');
      const card = cards()[0];
      expect(within(card).getByRole('link', { name: 'סיפור s-1' })).toHaveAttribute('href', '/read/s-1');
      expect(within(card).getByRole('button', { name: t('library.card.favorite') })).toHaveAttribute('aria-pressed', 'true');
      expect(within(card).getByRole('button', { name: t('library.card.actions', { title: 'סיפור s-1' }) })).toBeInTheDocument();
      expect(card).toHaveTextContent('שינה');
      expect(card).toHaveTextContent('פחד');
      expect(card).not.toHaveTextContent('גן');
      expect(card).toHaveTextContent('+2');
    });

    it('the star marks a favorite at once (4.3)', () => {
      renderShelf('c1');
      fireEvent.click(within(cards()[0]).getByRole('button', { name: t('library.card.favorite') }));
      expect(mocks.update).toHaveBeenCalledWith({ storyId: 's-1', changes: { is_favorite: true } }, expect.anything());
    });

    it('a favorite that was not saved says so (E-53)', async () => {
      mocks.update.mockImplementation(failWith());
      renderShelf('c1');
      fireEvent.click(within(cards()[0]).getByRole('button', { name: t('library.card.favorite') }));
      expect(await screen.findByText(t('library.errors.E53'))).toBeInTheDocument();
    });

    it('a story gone on another device says so and is fetched again (E-52)', async () => {
      mocks.update.mockImplementation(failWith(404));
      const { queryClient } = renderShelf('c1');
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
      fireEvent.click(within(cards()[0]).getByRole('button', { name: t('library.card.favorite') }));
      expect(await screen.findByText(t('library.errors.E52'))).toBeInTheDocument();
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['libraryStories'] });
    });
  });

  describe('search, sort and filter (2.4, 19)', () => {
    beforeEach(() => {
      mocks.useLibraryStories.mockReturnValue(
        list([
          saved('s-1', 'c1', 5, '2026-12-01T10:00:00Z', { title: 'נועה והחושך', labels: ['שינה'] }),
          saved('s-2', 'c1', 1, '2026-12-03T10:00:00Z', { title: 'כשסבתא נסעה', is_favorite: true, labels: ['משפחה', 'שינה'] }),
          saved('s-3', 'c1', 3, '2026-12-02T10:00:00Z', { title: 'ארנב בגן', labels: ['גן'] }),
        ]),
      );
    });

    it('the search finds titles and tags, ignoring nikud, after a short pause', () => {
      vi.useFakeTimers();
      try {
        renderShelf('c1');
        expect(screen.getByRole('searchbox', { name: t('library.search.shelf') })).toBeInTheDocument();
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'חוֹשֶׁךְ' } });
        expect(readLinks()).toHaveLength(3);
        act(() => void vi.advanceTimersByTime(150));
        expect(readLinks()).toEqual(['/read/s-1']);
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'משפ' } });
        act(() => void vi.advanceTimersByTime(150));
        expect(readLinks()).toEqual(['/read/s-2']);
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });
        act(() => void vi.advanceTimersByTime(150));
        expect(screen.getByText(t('library.results.none'))).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('the sheet sorts and filters, counts what matches, and shows the choices as chips', () => {
      renderShelf('c1');
      expect(readLinks()).toEqual(['/read/s-2', '/read/s-3', '/read/s-1']);
      fireEvent.click(screen.getByRole('button', { name: t('library.filter.title') }));
      expect(dialog()).toHaveAccessibleName(t('library.filter.title'));
      // The tags in view, most used first.
      const tags = within(dialog()).getByRole('group', { name: t('library.filter.tags') });
      expect(within(tags).getAllByRole('checkbox').map((box) => box.closest('label')?.textContent)).toEqual(['שינה', 'גן', 'משפחה']);
      fireEvent.click(within(dialog()).getByRole('radio', { name: t('library.filter.sort.mostRead') }));
      fireEvent.click(within(tags).getByRole('checkbox', { name: 'שינה' }));
      expect(within(dialog()).getByRole('button', { name: t('library.filter.show', { count: 2 }) })).toBeEnabled();
      fireEvent.click(within(dialog()).getByRole('checkbox', { name: t('library.filter.favoritesOnly') }));
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.filter.show', { count: 1 }) }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(readLinks()).toEqual(['/read/s-2']);
      // ✕ on a chip removes that choice.
      fireEvent.click(screen.getByRole('button', { name: t('library.filter.removeChip', { name: t('library.filter.favoritesChip') }) }));
      expect(readLinks()).toEqual(['/read/s-1', '/read/s-2']);
      fireEvent.click(screen.getByRole('button', { name: t('library.filter.removeChip', { name: t('library.filter.sort.mostRead') }) }));
      expect(readLinks()).toEqual(['/read/s-2', '/read/s-1']);
    });

    it('with nothing matching the button says so and is disabled; ניקוי resets and stays open', () => {
      renderShelf('c1');
      fireEvent.click(screen.getByRole('button', { name: t('library.filter.title') }));
      fireEvent.click(within(dialog()).getByRole('checkbox', { name: 'גן' }));
      fireEvent.click(within(dialog()).getByRole('checkbox', { name: t('library.filter.favoritesOnly') }));
      expect(within(dialog()).getByRole('button', { name: t('library.filter.none') })).toBeDisabled();
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.filter.clear') }));
      expect(within(dialog()).getByRole('radio', { name: t('library.filter.sort.newest') })).toBeChecked();
      expect(within(dialog()).getByRole('checkbox', { name: 'גן' })).not.toBeChecked();
      expect(within(dialog()).getByRole('button', { name: t('library.filter.show', { count: 3 }) })).toBeEnabled();
    });

    it('closing the sheet another way applies nothing', () => {
      renderShelf('c1');
      fireEvent.click(screen.getByRole('button', { name: t('library.filter.title') }));
      fireEvent.click(within(dialog()).getByRole('radio', { name: t('library.filter.sort.title') }));
      fireEvent.keyDown(dialog(), { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(readLinks()).toEqual(['/read/s-2', '/read/s-3', '/read/s-1']);
    });

    it('each shelf keeps its own view while the app is open', () => {
      const { unmount } = renderShelf('c1');
      fireEvent.click(screen.getByRole('button', { name: t('library.filter.title') }));
      fireEvent.click(within(dialog()).getByRole('radio', { name: t('library.filter.sort.title') }));
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.filter.show', { count: 3 }) }));
      unmount();
      renderShelf('c1');
      expect(screen.getByRole('button', { name: t('library.filter.removeChip', { name: t('library.filter.sort.title') }) })).toBeInTheDocument();
    });
  });

  describe('story actions (20)', () => {
    it('the sheet names the story, its shelf and its date, and toggles the favorite', () => {
      renderShelf('c1');
      openActions('סיפור s-1');
      expect(dialog()).toHaveAccessibleName('סיפור s-1');
      expect(dialog()).toHaveTextContent(t('library.shelf.childTitle', { name: 'נועה' }));
      expect(dialog()).toHaveTextContent(t('library.actions.tagCount', { count: 0 }));
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.actions.favoriteAdd') }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mocks.update).toHaveBeenCalledWith({ storyId: 's-1', changes: { is_favorite: true } }, expect.anything());
    });

    it('moves a story to another shelf, with the toast naming it', async () => {
      mocks.update.mockImplementation((_vars: unknown, callbacks: Callbacks) =>
        callbacks.onSuccess?.({ ...saved('s-1', 'c2') }));
      renderShelf('c1');
      openActions('סיפור s-1');
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.actions.move') }));
      expect(dialog()).toHaveAccessibleName(t('library.picker.moveTitle'));
      expect(within(dialog()).getByRole('radio', { name: new RegExp(t('library.shelf.childTitle', { name: 'נועה' })) })).toBeDisabled();
      fireEvent.click(within(dialog()).getByRole('radio', { name: t('library.shelf.childTitle', { name: 'איתי' }) }));
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.picker.move') }));
      expect(mocks.update).toHaveBeenCalledWith({ storyId: 's-1', changes: { created_for: 'c2' } }, expect.anything());
      expect(await screen.findByText(t('library.toast.movedToChild', { name: 'איתי' }))).toBeInTheDocument();
    });

    it('a move to a child removed elsewhere says so and fetches the children again (E-60)', async () => {
      mocks.update.mockImplementation(failWith(403));
      const { queryClient } = renderShelf('c1');
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
      openActions('סיפור s-1');
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.actions.move') }));
      fireEvent.click(within(dialog()).getByRole('radio', { name: t('library.shelf.childTitle', { name: 'איתי' }) }));
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.picker.move') }));
      expect(await screen.findByText(t('library.errors.E60'))).toBeInTheDocument();
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['familyChildren'] });
    });

    it('duplicates a story to a shelf; the picker waits for the answer', async () => {
      renderShelf('c1');
      openActions('סיפור s-1');
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.actions.duplicate') }));
      expect(dialog()).toHaveAccessibleName(t('library.picker.duplicateTitle'));
      fireEvent.click(within(dialog()).getByRole('radio', { name: t('library.shelf.generalTitle') }));
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.picker.duplicate') }));
      expect(mocks.duplicate).toHaveBeenCalledWith({ storyId: 's-1', createdFor: null }, expect.anything());
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      act(() => mocks.duplicate.mock.calls[0][1].onSuccess(saved('s-9', null)));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(await screen.findByText(t('library.toast.duplicatedToGeneral'))).toBeInTheDocument();
    });

    it('a failed duplicate keeps the picker open (E-54)', async () => {
      mocks.duplicate.mockImplementation(failWith());
      renderShelf('c1');
      openActions('סיפור s-1');
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.actions.duplicate') }));
      fireEvent.click(within(dialog()).getByRole('radio', { name: t('library.shelf.generalTitle') }));
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.picker.duplicate') }));
      expect(await screen.findByText(t('library.errors.E54'))).toBeInTheDocument();
      expect(dialog()).toHaveAccessibleName(t('library.picker.duplicateTitle'));
    });

    it('a full library stops a duplicate (E-59)', async () => {
      mocks.duplicate.mockImplementation(failWith(409, 'library_full'));
      renderShelf('c1');
      openActions('סיפור s-1');
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.actions.duplicate') }));
      fireEvent.click(within(dialog()).getByRole('radio', { name: t('library.shelf.generalTitle') }));
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.picker.duplicate') }));
      expect(await screen.findByText(t('library.errors.E59'))).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('delete asks once more, naming the story, with focus on ביטול', async () => {
      mocks.remove.mockImplementation((_id: string, callbacks: Callbacks) => callbacks.onSuccess?.());
      renderShelf('c1');
      openActions('סיפור s-1');
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.actions.delete') }));
      const confirm = screen.getByRole('alertdialog', { name: t('library.delete.title') });
      expect(confirm).toHaveAccessibleDescription(t('library.delete.body', { title: 'סיפור s-1' }));
      expect(within(confirm).getByRole('button', { name: t('common.cancel') })).toHaveFocus();
      fireEvent.click(within(confirm).getByRole('button', { name: t('library.delete.confirm') }));
      expect(mocks.remove).toHaveBeenCalledWith('s-1', expect.anything());
      expect(await screen.findByText(t('library.toast.deleted'))).toBeInTheDocument();
    });

    it('ביטול deletes nothing', () => {
      renderShelf('c1');
      openActions('סיפור s-1');
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.actions.delete') }));
      fireEvent.click(screen.getByRole('button', { name: t('common.cancel') }));
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(mocks.remove).not.toHaveBeenCalled();
    });

    it('a failed delete says so (E-55)', async () => {
      mocks.remove.mockImplementation(failWith(503));
      renderShelf('c1');
      openActions('סיפור s-1');
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.actions.delete') }));
      fireEvent.click(screen.getByRole('button', { name: t('library.delete.confirm') }));
      expect(await screen.findByText(t('library.errors.E55'))).toBeInTheDocument();
    });
  });

  describe('tags (21)', () => {
    beforeEach(() => {
      mocks.useLibraryStories.mockReturnValue(
        list([
          saved('s-1', 'c1', 0, undefined, { labels: ['שינה'] }),
          saved('s-2', null, 0, undefined, { labels: ['גן', 'שינה', 'משפחה'] }),
          saved('s-3', null, 0, undefined, { labels: ['גן'] }),
        ]),
      );
    });
    const openTags = () => {
      openActions('סיפור s-1');
      fireEvent.click(within(dialog()).getByRole('button', { name: new RegExp(t('library.actions.editTags')) }));
    };

    it("offers the family's other tags, most used first, narrowed by typing", () => {
      renderShelf('c1');
      openTags();
      expect(dialog()).toHaveAccessibleName(t('library.tags.title'));
      expect(dialog()).toHaveTextContent(t('library.tags.count', { count: 1 }));
      const yours = within(dialog()).getByRole('region', { name: t('library.tags.yours') });
      expect(within(yours).getAllByRole('button').map((button) => button.textContent)).toEqual(['גן', 'משפחה']);
      fireEvent.change(within(dialog()).getByRole('textbox', { name: t('library.tags.field') }), { target: { value: 'מש' } });
      expect(within(yours).getAllByRole('button').map((button) => button.textContent)).toEqual(['משפחה']);
    });

    it('adds typed and offered tags, removes one, and saves the whole list', () => {
      renderShelf('c1');
      openTags();
      const field = within(dialog()).getByRole('textbox', { name: t('library.tags.field') });
      fireEvent.change(field, { target: { value: '  חושך   גדול ' } });
      fireEvent.submit(field.closest('form')!);
      fireEvent.click(within(dialog()).getByRole('button', { name: 'גן' }));
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.tags.remove', { tag: 'שינה' }) }));
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.tags.save') }));
      expect(mocks.update).toHaveBeenCalledWith({ storyId: 's-1', changes: { labels: ['חושך גדול', 'גן'] } }, expect.anything());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('a tag already on the story, ignoring case, is refused (E-57)', () => {
      mocks.useLibraryStories.mockReturnValue(list([saved('s-1', 'c1', 0, undefined, { labels: ['Sleep'] })]));
      renderShelf('c1');
      openTags();
      const field = within(dialog()).getByRole('textbox', { name: t('library.tags.field') });
      fireEvent.change(field, { target: { value: 'sleep' } });
      fireEvent.submit(field.closest('form')!);
      expect(field).toHaveAccessibleDescription(t('library.errors.E57'));
    });

    it('20 characters is the limit (E-56); 5 tags disable the field (E-58)', () => {
      mocks.useLibraryStories.mockReturnValue(list([saved('s-1', 'c1', 0, undefined, { labels: ['א', 'ב', 'ג', 'ד'] })]));
      renderShelf('c1');
      openTags();
      const field = within(dialog()).getByRole('textbox', { name: t('library.tags.field') });
      expect(field).toHaveAttribute('maxlength', '20');
      fireEvent.change(field, { target: { value: 'א'.repeat(20) } });
      expect(field).toHaveAccessibleDescription(t('library.errors.E56'));
      fireEvent.change(field, { target: { value: 'ה' } });
      fireEvent.submit(field.closest('form')!);
      expect(field).toBeDisabled();
      expect(within(dialog()).getByText(t('library.errors.E58'))).toBeInTheDocument();
    });

    it('unchanged tags just close the sheet', () => {
      renderShelf('c1');
      openTags();
      fireEvent.click(within(dialog()).getByRole('button', { name: t('library.tags.save') }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mocks.update).not.toHaveBeenCalled();
    });
  });
});
