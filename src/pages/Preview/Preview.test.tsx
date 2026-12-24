import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import PreviewPage from '.';
import { renderPage, t } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  isPending: false,
  approve: vi.fn(),
  isApproving: false,
  useStory: vi.fn(),
}));
vi.mock('../../api', () => ({
  useStory: mocks.useStory,
  useEditStory: () => ({ mutate: mocks.mutate, isPending: mocks.isPending }),
  useApproveStory: () => ({ mutate: mocks.approve, isPending: mocks.isApproving }),
}));

const story = {
  id: 's-1',
  title: 'הציפור האמיצה',
  edits_left: 2,
  chapters: [
    { chapter_num: 1, title: 'ההתחלה', text: 'היה היה ילד קטן' },
    { chapter_num: 2, title: '', text: 'והוא גדל' },
  ],
};

// These two keys have no locale entry yet; the components show their inline fallback.
const editToggle = () => screen.getByRole('button', { name: new RegExp(t('preview.editStoryTitle', 'עריכת הסיפור')) });
const storyToggle = () => screen.getByRole('button', { name: t('preview.storyContent', 'תוכן הסיפור') });
const sendButton = () => screen.getByRole('button', { name: t('preview.sendEdits') });
const generateButton = () => screen.getByRole('button', { name: t('preview.generate') });
const editBox = () => screen.getByLabelText(t('preview.editLabel'));

function renderPreview(state: unknown = { story }) {
  return renderPage(<PreviewPage />, { path: '/preview/:storyId', url: '/preview/s-1', state });
}

function typeEdit(text: string) {
  fireEvent.click(editToggle());
  fireEvent.change(editBox(), { target: { value: text } });
}

describe('Preview', () => {
  beforeEach(() => {
    mocks.mutate.mockReset();
    mocks.isPending = false;
    mocks.approve.mockReset();
    mocks.isApproving = false;
    mocks.useStory.mockReset().mockReturnValue({ data: undefined, isLoading: false });
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('shows the story it arrived with, without fetching it', () => {
    renderPreview();
    expect(screen.getByRole('heading', { name: 'ההתחלה' })).toBeInTheDocument();
    expect(screen.getByText('היה היה ילד קטן')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: `${t('preview.chapter')} 2` })).toBeInTheDocument();
    expect(mocks.useStory).toHaveBeenCalledWith(null);
  });

  it('fetches the story by its id when opened directly', () => {
    mocks.useStory.mockReturnValue({ data: story, isLoading: false });
    renderPreview(null);
    expect(mocks.useStory).toHaveBeenCalledWith('s-1');
    expect(screen.getByText('היה היה ילד קטן')).toBeInTheDocument();
  });

  it('shows a spinner while the story loads', () => {
    mocks.useStory.mockReturnValue({ data: undefined, isLoading: true });
    renderPreview(null);
    expect(screen.queryByText(t('reading.notFound'))).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows not found with a way home when there is no story', () => {
    renderPreview(null);
    expect(screen.getByRole('heading', { name: t('reading.notFound') })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('reading.backHome') })).toHaveAttribute('href', '/');
  });

  it('the story section collapses and opens again', () => {
    renderPreview();
    fireEvent.click(storyToggle());
    expect(screen.queryByText('היה היה ילד קטן')).not.toBeInTheDocument();
    fireEvent.click(storyToggle());
    expect(screen.getByText('היה היה ילד קטן')).toBeInTheDocument();
  });

  it('shows the edits left and the edit instruction', () => {
    renderPreview();
    expect(screen.getByText(t('preview.instruction'))).toBeInTheDocument();
    expect(screen.getByText(t('preview.remainingEdits', { count: 2 }))).toBeInTheDocument();
  });

  it('send is disabled until an edit is typed, and typing one blocks reading', () => {
    renderPreview();
    expect(sendButton()).toBeDisabled();
    expect(generateButton()).toBeEnabled();
    typeEdit('שהציפור תהיה כחולה');
    expect(sendButton()).toBeEnabled();
    expect(generateButton()).toBeDisabled();
    expect(generateButton()).toHaveAttribute('title', t('preview.editBoxNotEmpty'));
  });

  it('an edit of only spaces cannot be sent and does not block reading', () => {
    renderPreview();
    typeEdit('   ');
    expect(sendButton()).toBeDisabled();
    expect(generateButton()).toBeEnabled();
  });

  it('sends the edit with the active user id', () => {
    sessionStorage.setItem('active_user_id', 'u-1');
    renderPreview();
    typeEdit('שהציפור תהיה כחולה');
    fireEvent.click(sendButton());
    expect(mocks.mutate).toHaveBeenCalledWith(
      { storyId: 's-1', data: { edit_request: 'שהציפור תהיה כחולה', user_id: 'u-1' } },
      expect.anything(),
    );
  });

  it('on success shows the edited story, clears the box and updates the edits left', () => {
    const edited = { ...story, edits_left: 1, chapters: [{ chapter_num: 1, title: 'ההתחלה', text: 'ציפור כחולה עפה' }] };
    mocks.mutate.mockImplementation((_p, { onSuccess }) => onSuccess({ story: edited }));
    renderPreview();
    typeEdit('שהציפור תהיה כחולה');
    fireEvent.click(sendButton());
    expect(screen.getByText('ציפור כחולה עפה')).toBeInTheDocument();
    expect(screen.queryByText('היה היה ילד קטן')).not.toBeInTheDocument();
    expect(editBox()).toHaveValue('');
    expect(screen.getByText(t('preview.remainingEdits', { count: 1 }))).toBeInTheDocument();
  });

  it('with no edits left the box is locked, send is disabled and reading is open', () => {
    renderPreview({ story: { ...story, edits_left: 0 } });
    expect(screen.getByText(t('preview.instructionNoEditsLeft'))).toBeInTheDocument();
    expect(screen.getByText(t('preview.noEditsLeft'))).toBeInTheDocument();
    fireEvent.click(editToggle());
    expect(editBox()).toBeDisabled();
    expect(sendButton()).toBeDisabled();
    expect(generateButton()).toBeEnabled();
  });

  it('a story with no edits_left counts as no edits left', () => {
    renderPreview({ story: { ...story, edits_left: undefined } });
    expect(screen.getByText(t('preview.noEditsLeft'))).toBeInTheDocument();
  });

  it('a refusal that says no edits are left locks editing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.mutate.mockImplementation((_p, { onError }) => onError({ response: { status: 403, data: { edits_left: 0 } } }));
    renderPreview();
    typeEdit('עוד שינוי');
    fireEvent.click(sendButton());
    expect(screen.getByText(t('preview.noEditsLeft'))).toBeInTheDocument();
    expect(editBox()).toBeDisabled();
    expect(editBox()).toHaveValue('עוד שינוי');
    expect(sendButton()).toBeDisabled();
    expect(generateButton()).toBeEnabled();
  });

  it('a blocked edit shows the safety message and keeps the typed text', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.mutate.mockImplementation((_p, { onError }) => onError({
      response: { data: { status: 'blocked', safety_alert: true, edits_left: 1, validation: { is_safe: false, reason: 'x', message: 'הבקשה נחסמה' } } },
    }));
    renderPreview();
    typeEdit('בקשה');
    fireEvent.click(sendButton());
    expect(screen.getByRole('heading', { name: 'הבקשה נחסמה' })).toBeInTheDocument();
    expect(screen.getByText(t('preview.remainingEdits', { count: 1 }))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'הבנתי, תודה' }));
    expect(screen.queryByText('הבקשה נחסמה')).not.toBeInTheDocument();
    expect(editBox()).toHaveValue('בקשה');
  });

  it('a network failure keeps the text and the edits left', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.mutate.mockImplementation((_p, { onError }) => onError(new Error('Network Error')));
    renderPreview();
    typeEdit('בקשה');
    fireEvent.click(sendButton());
    expect(editBox()).toHaveValue('בקשה');
    expect(screen.getByText(t('preview.remainingEdits', { count: 2 }))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'הבנתי, תודה' })).not.toBeInTheDocument();
  });

  it('generate approves the story, then opens the reader to fetch the illustrated one', () => {
    mocks.approve.mockImplementation((_id, { onSuccess }) => onSuccess());
    renderPreview();
    fireEvent.click(generateButton());
    expect(mocks.approve).toHaveBeenCalledWith('s-1', expect.anything());
    const location = screen.getByTestId('location');
    expect(location).toHaveTextContent('/read/s-1');
    expect(JSON.parse(location.dataset.state!)).toBeNull();
  });

  it('stays on the page until the approval answers', () => {
    renderPreview();
    fireEvent.click(generateButton());
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });

  it('when approval fails the reader still opens, with the story on hand', () => {
    mocks.approve.mockImplementation((_id, { onError }) => onError(new Error('boom')));
    renderPreview();
    fireEvent.click(generateButton());
    const location = screen.getByTestId('location');
    expect(location).toHaveTextContent('/read/s-1');
    expect(JSON.parse(location.dataset.state!)).toEqual({ story });
  });

  it('shows the loader while the story is approved', () => {
    mocks.isApproving = true;
    renderPreview();
    expect(screen.getByRole('img', { name: 'Loading' })).toBeInTheDocument();
  });

  it('shows the edit loader while an edit runs', () => {
    mocks.isPending = true;
    renderPreview();
    expect(screen.getByRole('img', { name: 'Loading' })).toBeInTheDocument();
  });
});
