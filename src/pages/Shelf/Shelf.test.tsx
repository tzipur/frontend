import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import ShelfPage from '.';
import { renderPage, t } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({
  useLibraryStories: vi.fn(),
  useFamilyChildren: vi.fn(),
}));
vi.mock('../../api', () => ({
  useLibraryStories: mocks.useLibraryStories,
  useFamilyChildren: mocks.useFamilyChildren,
}));

const saved = (id: string, created_for: string | null, read_count = 0, created_at = '2026-12-01T10:00:00Z') => ({
  story_id: id,
  title: `סיפור ${id}`,
  created_at,
  created_for,
  cover_image_url: null,
  read_count,
  last_read_at: null,
});
const child = (id: string, nickname: string) => ({
  child_user_id: id, child_nickname: nickname, birth_year: 2020, gender: null, avatar_id: 'lion', interests: [],
});
const list = (stories: unknown[]) => ({ data: { stories, ready: [] } });
const family = (children: unknown[]) => ({ data: { children }, isSuccess: true });
const loggedIn = { isLoggedIn: true, userId: 'u-1' };

function renderShelf(shelfId: string, auth: object = loggedIn) {
  return renderPage(<ShelfPage />, { path: '/library/shelf/:shelfId', url: `/library/shelf/${shelfId}`, auth });
}
const cards = () => screen.getAllByRole('listitem');

describe('Shelf (06)', () => {
  beforeEach(() => {
    mocks.useLibraryStories.mockReset().mockReturnValue(
      list([saved('s-1', 'c1', 2), saved('s-2', null, 1), saved('s-3', 'c1'), saved('s-4', 'gone')]),
    );
    mocks.useFamilyChildren.mockReset().mockReturnValue(family([child('c1', 'נועה')]));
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

  it('an empty shelf says so', () => {
    mocks.useLibraryStories.mockReturnValue(list([]));
    renderShelf('c1');
    expect(screen.getByText(t('library.shelf.empty'))).toBeInTheDocument();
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
});
