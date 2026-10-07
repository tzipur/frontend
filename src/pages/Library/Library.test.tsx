import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import LibraryPage from '.';
import { renderPage, t } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({
  useLibraryStories: vi.fn(),
  useProfile: vi.fn(),
}));
vi.mock('../../api', () => ({
  useLibraryStories: mocks.useLibraryStories,
  useProfile: mocks.useProfile,
}));

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ago = (days: number) => new Date(Date.now() - days * DAY - HOUR).toISOString();

const stories = [
  { story_id: 's-1', title: 'הציפור האמיצה', created_at: ago(0), created_for: 'c1', cover_image_url: 'https://cdn.example/1.png' },
  { story_id: 's-2', title: 'הדוב הישנוני', created_at: ago(1), created_for: 'gone' },
];
const loggedIn = { isLoggedIn: true, userId: 'u-1' };

function renderLibrary(auth = {}) {
  return renderPage(<LibraryPage />, { path: '/library', auth });
}

describe('Library', () => {
  beforeEach(() => {
    mocks.useLibraryStories.mockReset().mockReturnValue({ data: stories, isLoading: false });
    mocks.useProfile.mockReset().mockReturnValue({ data: { children: [{ id: 'c1', nickname: 'נועה' }] } });
  });

  it('asks for the stories and the profile of the current user', () => {
    renderLibrary(loggedIn);
    expect(mocks.useLibraryStories).toHaveBeenCalledWith('u-1');
    expect(mocks.useProfile).toHaveBeenCalledWith('u-1', true);
  });

  it('lists the stories and names the child each one was made for', () => {
    renderLibrary(loggedIn);
    expect(screen.getByRole('heading', { name: t('library.title') })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'הציפור האמיצה' })).toBeInTheDocument();
    expect(screen.getByText(t('library.meta.createdForOn', { child: 'נועה', date: t('library.dates.today') }))).toBeInTheDocument();
  });

  it('a story for a child that is not in the profile shows only its date', () => {
    renderLibrary(loggedIn);
    expect(screen.getByText(t('library.meta.createdOn', { date: t('library.dates.yesterday') }))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(t('library.defaultChild')))).not.toBeInTheDocument();
  });

  it('dates within a week read as days ago, older ones as a date', () => {
    const old = '2026-01-15T12:00:00Z';
    mocks.useLibraryStories.mockReturnValue({
      data: [
        { story_id: 'a', title: 'א', created_at: ago(3), created_for: '' },
        { story_id: 'b', title: 'ב', created_at: old, created_for: '' },
      ],
      isLoading: false,
    });
    renderLibrary(loggedIn);
    expect(screen.getByText(t('library.meta.createdOn', { date: t('library.dates.daysAgo', { count: 3 }) }))).toBeInTheDocument();
    const formatted = new Date(old).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });
    expect(screen.getByText(t('library.meta.createdOn', { date: formatted }))).toBeInTheDocument();
  });

  it.each(['stories', 'data'])('accepts the stories wrapped in a %s field', (field) => {
    mocks.useLibraryStories.mockReturnValue({ data: { [field]: [stories[1]] }, isLoading: false });
    renderLibrary(loggedIn);
    expect(screen.getByRole('heading', { name: 'הדוב הישנוני' })).toBeInTheDocument();
  });

  it('opening a story goes to its reader', () => {
    renderLibrary(loggedIn);
    fireEvent.click(screen.getByRole('heading', { name: 'הדוב הישנוני' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/read/s-2');
  });

  it('the create banner goes to /create', () => {
    renderLibrary(loggedIn);
    fireEvent.click(screen.getByRole('button', { name: t('library.createBanner.title') }));
    expect(screen.getByTestId('location')).toHaveTextContent('/create');
  });

  it('shows the cover, and the placeholder when the cover fails', () => {
    renderLibrary(loggedIn);
    const cover = screen.getByRole('img', { name: 'הציפור האמיצה' });
    expect(cover).toHaveAttribute('src', 'https://cdn.example/1.png');
    fireEvent.error(cover);
    expect(screen.queryByRole('img', { name: 'הציפור האמיצה' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'הציפור האמיצה' })).toBeInTheDocument();
  });

  it('shows a spinner and no stories while loading', () => {
    mocks.useLibraryStories.mockReturnValue({ data: undefined, isLoading: true });
    renderLibrary(loggedIn);
    expect(screen.getByRole('heading', { name: t('library.title') })).toBeInTheDocument();
    expect(screen.queryByText(t('library.empty.text'))).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('with no stories offers to create the first one', () => {
    mocks.useLibraryStories.mockReturnValue({ data: [], isLoading: false });
    renderLibrary(loggedIn);
    expect(screen.getByText(t('library.empty.text'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('library.empty.create') }));
    expect(screen.getByTestId('location')).toHaveTextContent('/create');
  });

  it('a missing story list counts as empty', () => {
    mocks.useLibraryStories.mockReturnValue({ data: { unexpected: true }, isLoading: false });
    renderLibrary(loggedIn);
    expect(screen.getByText(t('library.empty.text'))).toBeInTheDocument();
  });

  it('a guest is warned that the stories may be lost', () => {
    renderLibrary();
    expect(screen.getByRole('heading', { name: t('library.guestWarning.title') })).toBeInTheDocument();
  });

  it('a signed in user gets no guest warning', () => {
    renderLibrary(loggedIn);
    expect(screen.queryByText(t('library.guestWarning.title'))).not.toBeInTheDocument();
  });

  it('a guest with no stories gets no guest warning', () => {
    mocks.useLibraryStories.mockReturnValue({ data: [], isLoading: false });
    renderLibrary();
    expect(screen.queryByText(t('library.guestWarning.title'))).not.toBeInTheDocument();
  });

  it.each([
    ['later', () => t('library.guestWarning.dismissBtn')],
    ['the close button', () => 'Close'],
  ])('the guest warning closes with %s and stays on the library', (_label, name) => {
    renderLibrary();
    fireEvent.click(screen.getByRole('button', { name: name() }));
    expect(screen.queryByText(t('library.guestWarning.title'))).not.toBeInTheDocument();
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });

  it('register in the guest warning goes to /register', () => {
    renderLibrary();
    fireEvent.click(screen.getByRole('button', { name: t('library.guestWarning.registerBtn') }));
    expect(screen.getByTestId('location')).toHaveTextContent('/register');
  });
});

