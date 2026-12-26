import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import LibraryPage from '.';
import { renderPage, t } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({
  useLibraryStories: vi.fn(),
  useFamilyChildren: vi.fn(),
  save: vi.fn(),
}));
vi.mock('../../api', () => ({
  useLibraryStories: mocks.useLibraryStories,
  useFamilyChildren: mocks.useFamilyChildren,
  useSaveStory: () => ({ mutate: mocks.save, isPending: false }),
  familyChildrenQuery: {
    queryKey: ['familyChildren'],
    queryFn: () => Promise.resolve(mocks.useFamilyChildren().data),
  },
}));

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const saved = (id: string, created_for: string | null, cover?: string) => ({
  story_id: id,
  title: `סיפור ${id}`,
  created_at: '2026-12-01T10:00:00Z',
  created_for,
  cover_image_url: cover,
  read_count: 0,
  last_read_at: null,
});
const ready = (id: string, overrides = {}) => ({
  ...saved(id, null),
  expires_at: inDays(4.5),
  edits_left: null,
  ...overrides,
});
const child = (id: string, nickname: string, avatar_id = 'lion') => ({
  child_user_id: id, child_nickname: nickname, birth_year: 2020, gender: null, avatar_id, interests: [],
});
const list = (stories: unknown[], readyOnes: unknown[] = []) => ({ data: { stories, ready: readyOnes } });
const family = (children: unknown[]) => ({ data: { children }, isSuccess: true });
const loggedIn = { isLoggedIn: true, userId: 'u-1' };

function renderLibrary(auth: object = loggedIn) {
  return renderPage(<LibraryPage />, { path: '/library', auth });
}
const readySection = () => screen.getByRole('region', { name: t('library.ready.title') });
const shelvesSection = () => screen.getByRole('region', { name: t('library.shelves.title') });

describe('Library (05)', () => {
  beforeEach(() => {
    mocks.useLibraryStories.mockReset().mockReturnValue(
      list([saved('s-1', 'c1', 'https://cdn.example/1.png'), saved('s-2', 'gone'), saved('s-3', null)]),
    );
    mocks.useFamilyChildren.mockReset().mockReturnValue(family([child('c1', 'נועה'), child('c2', 'יואב', 'fox')]));
    mocks.save.mockReset();
  });

  it('sends a visitor who is not signed in to the start', () => {
    renderLibrary({});
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it("asks for the current user's stories and children", () => {
    renderLibrary();
    expect(mocks.useLibraryStories).toHaveBeenCalledWith('u-1');
    expect(mocks.useFamilyChildren).toHaveBeenCalledWith(true);
    expect(screen.getByRole('heading', { level: 1, name: t('library.title') })).toBeInTheDocument();
  });

  it('the banner starts a new story', () => {
    renderLibrary();
    fireEvent.click(screen.getByRole('link', { name: t('library.banner.create') }));
    expect(screen.getByTestId('location')).toHaveTextContent('/create');
    expect(screen.getByTestId('location')).toHaveAttribute('data-state', 'null');
  });

  it('shows a spinner while loading', () => {
    mocks.useLibraryStories.mockReturnValue({ data: undefined });
    renderLibrary();
    expect(screen.getByLabelText(t('library.loading'))).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('a failed list says so in place of the shelves, with a retry (E-50)', () => {
    const refetch = vi.fn();
    mocks.useLibraryStories.mockReturnValue({ data: undefined, isError: true, isFetching: false, refetch });
    renderLibrary();
    expect(screen.getByRole('alert')).toHaveTextContent(t('library.errors.E50'));
    fireEvent.click(screen.getByRole('button', { name: t('library.retry') }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('one shelf per child, in order, then the general one', () => {
    renderLibrary();
    const rows = within(shelvesSection()).getAllByRole('link');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/library/shelf/c1', '/library/shelf/c2', '/library/shelf/general',
    ]);
    expect(rows[0]).toHaveTextContent(t('library.shelf.childTitle', { name: 'נועה' }));
    expect(rows[0]).toHaveTextContent(t('library.shelf.count', { count: 1 }));
    expect(rows[1]).toHaveTextContent(t('library.shelf.count', { count: 0 }));
    // A story for no child, and one for a child who is no longer listed.
    expect(rows[2]).toHaveTextContent(t('library.shelf.generalTitle'));
    expect(rows[2]).toHaveTextContent(t('library.shelf.generalCount', { count: 2 }));
  });

  it('a shelf row shows its covers, and the gradient for a story without one', () => {
    renderLibrary();
    const [first, , general] = within(shelvesSection()).getAllByRole('link');
    expect(first.querySelector('img')).toHaveAttribute('src', 'https://cdn.example/1.png');
    expect(general.querySelectorAll('[dir="ltr"] > span')).toHaveLength(2);
  });

  it('a family with no children gets an add-a-child tile before the general shelf', () => {
    mocks.useFamilyChildren.mockReturnValue(family([]));
    renderLibrary();
    const rows = within(shelvesSection()).getAllByRole('link');
    expect(rows[0]).toHaveTextContent(t('library.addChild'));
    expect(rows[0]).toHaveAttribute('href', '/profile');
    expect(rows[1]).toHaveAttribute('href', '/library/shelf/general');
    expect(rows[1]).toHaveTextContent(t('library.shelf.generalCount', { count: 3 }));
  });

  it('no add-a-child tile while the children load or when they failed', () => {
    mocks.useFamilyChildren.mockReturnValue({ data: undefined, isError: true });
    renderLibrary();
    expect(screen.queryByRole('link', { name: t('library.addChild') })).not.toBeInTheDocument();
  });

  it('with nothing saved and nothing ready, says the library is empty', () => {
    mocks.useLibraryStories.mockReturnValue(list([]));
    renderLibrary();
    expect(shelvesSection()).toHaveTextContent(t('library.emptyAll'));
    expect(within(shelvesSection()).queryAllByRole('link')).toHaveLength(0);
  });

  describe('ready to read', () => {
    it('is left out when nothing is ready', () => {
      renderLibrary();
      expect(screen.queryByRole('region', { name: t('library.ready.title') })).not.toBeInTheDocument();
    });

    it('names the child and the days left', () => {
      mocks.useLibraryStories.mockReturnValue(list([], [ready('r-1', { created_for: 'c1' }), ready('r-2', { expires_at: inDays(0.2) })]));
      renderLibrary();
      const [first, second] = within(readySection()).getAllByRole('listitem');
      expect(first).toHaveTextContent('סיפור r-1');
      expect(first).toHaveTextContent(`${t('library.ready.forChild', { name: 'נועה' })} · ${t('library.ready.daysLeft', { count: 5 })}`);
      expect(second).toHaveTextContent(t('library.ready.daysLeft', { count: 1 }));
      expect(second).not.toHaveTextContent(t('library.ready.forChild', { name: 'נועה' }));
      // With ready stories the shelves are listed even when none is saved.
      expect(shelvesSection()).not.toHaveTextContent(t('library.emptyAll'));
    });

    it('a story not yet read to the end opens the reader and offers no save', () => {
      mocks.useLibraryStories.mockReturnValue(list([], [ready('r-1')]));
      renderLibrary();
      expect(within(readySection()).queryByRole('button')).not.toBeInTheDocument();
      const links = within(readySection()).getAllByRole('link');
      expect(links).toHaveLength(1);
      expect(links[0]).toHaveAttribute('href', '/read/r-1');
    });

    it('a story whose request is still open opens the preview', () => {
      mocks.useLibraryStories.mockReturnValue(list([], [ready('r-1', { edits_left: 2 })]));
      renderLibrary();
      expect(within(readySection()).getByRole('link')).toHaveAttribute('href', '/preview/r-1');
    });

    it("a story read to the end saves to its child's shelf", async () => {
      mocks.useLibraryStories.mockReturnValue(list([], [ready('r-1', { created_for: 'c1', read_count: 1 })]));
      renderLibrary();
      fireEvent.click(within(readySection()).getByRole('button', { name: t('library.ready.save') }));
      await waitFor(() => expect(mocks.save).toHaveBeenCalled());
      expect(mocks.save.mock.calls[0][0]).toEqual({ storyId: 'r-1', createdFor: undefined });
    });

    it('a story read to the end for no child asks which shelf', async () => {
      mocks.useLibraryStories.mockReturnValue(list([], [ready('r-1', { read_count: 2 })]));
      renderLibrary();
      fireEvent.click(within(readySection()).getByRole('button', { name: t('library.ready.save') }));
      const dialog = await screen.findByRole('dialog', { name: t('library.picker.saveTitle') });
      expect(dialog).toHaveTextContent('סיפור r-1');
      expect(mocks.save).not.toHaveBeenCalled();
    });
  });
});
