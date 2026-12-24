import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import MainPage from '.';
import { renderPage, t } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({
  useLibraryStories: vi.fn(),
  useFamilyChildren: vi.fn(),
}));
vi.mock('../../api', () => ({
  useLibraryStories: mocks.useLibraryStories,
  useFamilyChildren: mocks.useFamilyChildren,
}));

const story = (n: number, cover?: string) => ({
  story_id: `s-${n}`,
  title: `סיפור ${n}`,
  created_at: '2026-12-01T10:00:00Z',
  created_for: null,
  cover_image_url: cover,
});
const child = (id: string, avatar_id: string) => ({
  child_user_id: id,
  child_nickname: id,
  birth_year: 2020,
  gender: null,
  avatar_id,
  interests: [],
});

function renderMain() {
  return renderPage(<MainPage />, { auth: { isLoggedIn: true, userId: 'u-1' } });
}
const libraryCard = () => screen.getByRole('link', { name: new RegExp(t('main.library.title')) });
const accountCard = () => screen.getByRole('link', { name: new RegExp(t('main.account.title')) });

describe('MainPage (18)', () => {
  beforeEach(() => {
    mocks.useLibraryStories.mockReset().mockReturnValue({ data: [story(1), story(2)] });
    mocks.useFamilyChildren.mockReset().mockReturnValue({ data: { children: [child('c1', 'lion')] } });
  });

  it('shows the question as the focused heading', () => {
    renderMain();
    const heading = screen.getByRole('heading', { level: 1, name: t('main.title') });
    expect(heading).toHaveFocus();
  });

  it('asks for the stories without the error toast, since the card shows none (LIB E-50)', () => {
    renderMain();
    expect(mocks.useLibraryStories).toHaveBeenCalledWith('u-1', { quiet: true });
  });

  it.each([
    [t('main.create.title'), '/create'],
    [t('main.library.title'), '/library'],
    [t('main.account.title'), '/profile'],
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
    mocks.useLibraryStories.mockReturnValue({ data: [story(1)] });
    renderMain();
    expect(libraryCard()).toHaveTextContent('סיפור אחד');
  });

  it('says the library is empty when there are no stories', () => {
    mocks.useLibraryStories.mockReturnValue({ data: [] });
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
    mocks.useLibraryStories.mockReturnValue({
      data: [story(1, 'https://cdn.example/1.png'), story(2), story(3), story(4, 'https://cdn.example/4.png')],
    });
    renderMain();
    const covers = libraryCard().querySelector('[dir="ltr"]')!.children;
    expect(covers).toHaveLength(3);
    expect(covers[0]).toHaveAttribute('src', 'https://cdn.example/1.png');
    expect(covers[1].tagName).toBe('SPAN');
  });

  it('swaps a cover that fails to load for its gradient', () => {
    mocks.useLibraryStories.mockReturnValue({ data: [story(1, 'https://cdn.example/broken.png')] });
    renderMain();
    const cover = libraryCard().querySelector('img')!;
    fireEvent.error(cover);
    expect(libraryCard().querySelector('img')).toBeNull();
  });

  it('shows up to three children figures on the account card', () => {
    mocks.useFamilyChildren.mockReturnValue({
      data: { children: [child('c1', 'lion'), child('c2', 'dolphin'), child('c3', 'fox'), child('c4', 'owl')] },
    });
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
});
