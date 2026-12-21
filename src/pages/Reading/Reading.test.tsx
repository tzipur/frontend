import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import ReadingPage from '.';
import { renderPage, t } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({ useStory: vi.fn() }));
vi.mock('../../api', () => ({ useStory: mocks.useStory }));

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

/** The previous and next arrows, in that order. They have no accessible name. */
const arrows = () => {
  const [prev, next] = screen.getAllByRole('button');
  return { prev, next };
};

function renderReading(state: unknown = { story }, auth = {}) {
  return renderPage(<ReadingPage />, { path: '/read/:storyId', url: '/read/s-1', state, auth });
}

function goForward(times: number) {
  for (let i = 0; i < times; i++) fireEvent.click(arrows().next);
}

describe('Reading', () => {
  beforeEach(() => {
    mocks.useStory.mockReset().mockReturnValue({ data: undefined, isLoading: false });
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
    // The end page's first button is its back arrow.
    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(screen.getByText('סוף טוב')).toBeInTheDocument();
  });

  it('save sends a guest to register and a registered parent to the library', () => {
    const { unmount } = renderReading();
    goForward(5);
    fireEvent.click(screen.getByRole('button', { name: t('reading.end.save') }));
    expect(screen.getByTestId('location')).toHaveTextContent('/register');
    unmount();

    renderReading({ story }, { isLoggedIn: true, userId: 'u-1' });
    goForward(5);
    fireEvent.click(screen.getByRole('button', { name: t('reading.end.save') }));
    expect(screen.getByTestId('location')).toHaveTextContent('/library');
  });

  it('fetches the story by its id when opened directly', () => {
    mocks.useStory.mockReturnValue({ data: story, isLoading: false });
    renderReading(null);
    expect(mocks.useStory).toHaveBeenCalledWith('s-1');
    expect(screen.getByRole('heading', { level: 1, name: story.title })).toBeInTheDocument();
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

  it('shows the placeholder when the story has no cover', () => {
    renderReading({ story: { ...story, cover_image_url: undefined } });
    expect(screen.queryByRole('img', { name: 'Story Illustration' })).not.toBeInTheDocument();
  });

  it('a story without chapters goes straight to the end page', () => {
    renderReading({ story: { ...story, chapters: [] } });
    expect(screen.getByRole('heading', { name: t('reading.end.title') })).toBeInTheDocument();
  });
});
