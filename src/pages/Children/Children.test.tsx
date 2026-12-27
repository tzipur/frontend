import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Link } from 'react-router-dom';
import ChildrenPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { defaultChildRules, FIGURE_IDS } from '../../lib/children';
import { deviceStore } from '../../lib/deviceStore';
import type { FamilyChild } from '../../api/registration';

const mocks = vi.hoisted(() => ({
  listChildren: vi.fn(),
  getLibrary: vi.fn(),
  updateChild: vi.fn(),
  addChild: vi.fn(),
  removeChild: vi.fn(),
}));
vi.mock('../../api/registration', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/registration')>();
  return { ...actual, registrationRequests: { ...actual.registrationRequests, listChildren: mocks.listChildren } };
});
vi.mock('../../api/stories', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/stories')>();
  return { ...actual, storyRequests: { ...actual.storyRequests, getLibrary: mocks.getLibrary } };
});
vi.mock('./lib/childFlow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/childFlow')>()),
  updateChild: mocks.updateChild,
  addChild: mocks.addChild,
  removeChild: mocks.removeChild,
}));

const rules = defaultChildRules();
const child = (id: string, nickname: string, birth_year: number, overrides: Partial<FamilyChild> = {}): FamilyChild => ({
  child_user_id: id, child_nickname: nickname, birth_year, gender: 'girl', avatar_id: 'fox', interests: [], ...overrides,
});
const NOA = child('c-1', 'נועה', rules.birth_year_max, { interests: ['ציור'] });
const YOAV = child('c-2', 'יואב', rules.birth_year_min, { gender: 'boy', avatar_id: 'lion' });
const family = (children: FamilyChild[], max = rules.max_children) =>
  mocks.listChildren.mockResolvedValue({ children, rules: { ...rules, max_children: max }, avatar_ids: [...FIGURE_IDS] });

const loggedIn = { isLoggedIn: true, userId: 'u-1' };
function renderChildren({ url = '/children', auth = loggedIn }: { url?: string; auth?: object } = {}) {
  return renderPage(
    <>
      <ChildrenPage />
      <Link to="/library">away</Link>
    </>,
    { path: '/children', url, auth, dataRouter: true, withToaster: true },
  );
}
const rowOf = (name: string) => screen.findByRole('button', { name: new RegExp(`^${name},`) });
const nickname = () => screen.getByLabelText(t('register.child.nickname'));
const saveButton = () => screen.getByRole('button', { name: t('children.save') });

describe('Children (14)', () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    family([NOA, YOAV]);
    mocks.getLibrary.mockResolvedValue({ stories: [], ready: [] });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('sends a visitor who is not signed in to the start', () => {
    renderChildren({ auth: {} });
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it('lists the children oldest first, with the count', async () => {
    renderChildren();
    expect(screen.getByRole('status')).toBeInTheDocument();
    const rows = await screen.findAllByRole('button', { expanded: false });
    expect(rows[0]).toHaveAccessibleName(t('children.rowName', { name: 'יואב', age: t('children.age.boy', { age: 9 }) }));
    expect(rows[1]).toHaveTextContent('נועה');
    expect(rows[1]).toHaveTextContent('ציור');
    expect(screen.getByRole('heading', { level: 1, name: `${t('children.title')} 2/${rules.max_children}` })).toBeInTheDocument();
  });

  it('opens a new form when there are no children (KIDS 2.5)', async () => {
    family([]);
    renderChildren();
    expect(await screen.findByLabelText(t('register.child.nickname'))).toHaveValue('');
  });

  it('opens a new form, focused, for ?new=1 from the library', async () => {
    renderChildren({ url: '/children?new=1' });
    await waitFor(() => expect(nickname()).toHaveFocus());
  });

  it('saves an edited child and closes the form', async () => {
    mocks.updateChild.mockImplementation((id: string, fields: object) => Promise.resolve({ ok: true, child: { child_user_id: id, ...fields } }));
    renderChildren();
    fireEvent.click(await rowOf('נועה'));
    expect(saveButton()).toBeDisabled();
    fireEvent.change(nickname(), { target: { value: 'נוני' } });
    fireEvent.click(saveButton());
    await screen.findByText(t('children.saved', { name: 'נוני' }));
    expect(mocks.updateChild).toHaveBeenCalledWith('c-1', expect.objectContaining({ child_nickname: 'נוני' }));
    expect(screen.queryByLabelText(t('register.child.nickname'))).not.toBeInTheDocument();
    expect(await rowOf('נוני')).toBeInTheDocument();
  });

  it('closes an unchanged form with the chevron, and keeps edits when closed', async () => {
    renderChildren();
    fireEvent.click(await rowOf('נועה'));
    fireEvent.change(nickname(), { target: { value: 'נוני' } });
    fireEvent.click(screen.getByRole('button', { name: /^נועה,/, expanded: true }));
    expect(screen.queryByLabelText(t('register.child.nickname'))).not.toBeInTheDocument();
    fireEvent.click(await rowOf('נועה'));
    expect(nickname()).toHaveValue('נוני');
  });

  it('shows E-41 under the nickname when the server refuses it', async () => {
    mocks.updateChild.mockResolvedValue({ ok: false, error: 'E41' });
    renderChildren();
    fireEvent.click(await rowOf('נועה'));
    fireEvent.change(nickname(), { target: { value: 'נוני' } });
    fireEvent.click(saveButton());
    expect(await screen.findByText(t('register.errors.E41'))).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it('adds a child', async () => {
    mocks.addChild.mockImplementation((fields: object) => Promise.resolve({ ok: true, child: { child_user_id: 'c-9', ...fields } }));
    renderChildren();
    fireEvent.click(await screen.findByRole('button', { name: t('children.add') }));
    fireEvent.change(nickname(), { target: { value: 'תמר' } });
    fireEvent.change(screen.getByLabelText(t('register.child.birthYear')), { target: { value: String(rules.birth_year_max) } });
    fireEvent.click(saveButton());
    await screen.findByText(t('children.saved', { name: 'תמר' }));
    expect(mocks.addChild).toHaveBeenCalledWith(expect.objectContaining({ child_nickname: 'תמר' }));
  });

  it('replaces the add button with the limit at the most children', async () => {
    family([NOA, YOAV], 2);
    renderChildren();
    expect(await screen.findByText(t('register.errors.E44', { n: 2 }))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('children.add') })).not.toBeInTheDocument();
  });

  it('removes a child, asking about the stories (15)', async () => {
    mocks.getLibrary.mockResolvedValue({ stories: [{ story_id: 's-1', created_for: 'c-1' }], ready: [] });
    mocks.removeChild.mockResolvedValue({ ok: true, gone: false });
    renderChildren();
    fireEvent.click(await rowOf('נועה'));
    fireEvent.click(screen.getByRole('button', { name: t('children.removeChild', { name: 'נועה' }) }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(t('children.remove.question.girl', { count: 1 }));
    fireEvent.click(within(dialog).getByLabelText(t('children.remove.delete')));
    fireEvent.click(within(dialog).getByRole('button', { name: t('children.remove.confirm', { name: 'נועה' }) }));
    await screen.findByText(t('children.removed', { name: 'נועה' }));
    expect(mocks.removeChild).toHaveBeenCalledWith('c-1', 'delete');
    expect(screen.queryByText('נועה')).not.toBeInTheDocument();
  });

  it('keeps the dialog open with E-71 when removing fails', async () => {
    mocks.removeChild.mockResolvedValue({ ok: false, error: 'KIDS_E71' });
    renderChildren();
    fireEvent.click(await rowOf('נועה'));
    fireEvent.click(screen.getByRole('button', { name: t('children.removeChild', { name: 'נועה' }) }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).not.toHaveTextContent(t('children.remove.questionUnknown.girl'));
    fireEvent.click(within(dialog).getByRole('button', { name: t('children.remove.confirm', { name: 'נועה' }) }));
    expect(await within(dialog).findByText(t('children.errors.E71'))).toBeInTheDocument();
    expect(mocks.removeChild).toHaveBeenCalledWith('c-1', 'move');
  });

  it('shows E-72 with a retry when the list fails to load', async () => {
    mocks.listChildren.mockRejectedValueOnce(new Error('down'));
    renderChildren();
    expect(await screen.findByText(t('children.errors.E72'))).toBeInTheDocument();
    family([NOA]);
    fireEvent.click(screen.getByRole('button', { name: t('register.retry') }));
    expect(await rowOf('נועה')).toBeInTheDocument();
  });

  it('opens children left in the registration draft, marked as draft', async () => {
    deviceStore.setChildrenDraft([{ nickname: 'דור', birth_year: rules.birth_year_max, gender: null, avatar_id: 'owl', interests: [] }]);
    renderChildren();
    expect(await screen.findByText(t('children.draft'))).toBeInTheDocument();
    expect(nickname()).toHaveValue('דור');
    fireEvent.click(screen.getByRole('button', { name: t('children.draftRemove') }));
    expect(screen.queryByText(t('children.draft'))).not.toBeInTheDocument();
    expect(deviceStore.getChildrenDraft()).toBeNull();
  });

  it('asks before leaving with unsaved changes', async () => {
    renderChildren();
    fireEvent.click(await rowOf('נועה'));
    fireEvent.change(nickname(), { target: { value: 'נוני' } });
    fireEvent.click(screen.getByRole('link', { name: 'away' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: t('common.leave.stay') }));
    expect(nickname()).toHaveValue('נוני');
    fireEvent.click(screen.getByRole('link', { name: 'away' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: t('common.leave.confirm') }));
    expect(await screen.findByTestId('location')).toHaveTextContent('/library');
  });
});
