import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderPage, t } from '../../../test/renderPage';
import { currentYear, defaultChildRules, type ChildRules } from '../../../lib/children';
import { deviceStore } from '../../../lib/deviceStore';
import type { ChildrenList, FamilyChild, NewChild } from '../../../api/registration';
import type { SaveOutcome } from '../lib/authFlow';
import type { ErrorId } from '../lib/errors';
import Step4Children from './Step4Children';

const requests = vi.hoisted(() => ({ listChildren: vi.fn() }));
vi.mock('../../../api/registration', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/registration')>()),
  registrationRequests: requests,
}));

const YEAR = currentYear();
const SUPPORTED = String(YEAR - 5);
const TOO_YOUNG = String(YEAR - 1);

const actions = {
  saveChild: vi.fn<(child: NewChild) => Promise<SaveOutcome>>(),
  saveChildren: vi.fn<(children: NewChild[]) => Promise<SaveOutcome>>(),
  skip: vi.fn(),
  finish: vi.fn(),
  report: vi.fn<(error: ErrorId, retry?: () => void) => void>(),
};

const familyChild = (child_nickname: string, avatar_id: string): FamilyChild => ({
  child_user_id: `id-${child_nickname}`,
  child_nickname,
  birth_year: YEAR - 6,
  gender: null,
  avatar_id,
  interests: [],
});

const list = (children: FamilyChild[] = [], rules: Partial<ChildRules> = {}): ChildrenList => ({
  children,
  rules: { ...defaultChildRules(), ...rules },
  avatar_ids: ['lion', 'fox', 'owl'],
});

async function renderStep({ online = true } = {}) {
  const view = renderPage(<Step4Children online={online} actions={actions} />, { path: '/register', withToaster: true });
  await screen.findByRole('heading', { name: t('register.step4.title') });
  await act(async () => {});
  return view;
}

const nickname = (i = 0) => screen.getAllByLabelText(t('register.child.nickname'))[i];
const year = (i = 0) => screen.getAllByLabelText(t('register.child.birthYear'))[i];
const figureOf = (i = 0) => document.getElementById(`child-${i}-figure`)!.textContent;
/** סיום, or שמירה וסיום while a form holds a child not saved yet. */
const finishButton = () =>
  screen.queryByRole('button', { name: t('register.step4.finish') }) ??
  screen.getByRole('button', { name: t('register.step4.saveAndFinish') });
const saveButtons = () => screen.getAllByRole('button', { name: t('register.step4.saveChild') });
const saveOne = (i = 0) => act(async () => void fireEvent.click(saveButtons()[i]));
const skipButton = () => screen.getByRole('button', { name: t('register.step4.skip') });
const addButton = () => screen.queryByRole('button', { name: t('register.step4.addChild') });
const submit = () => act(async () => void fireEvent.click(finishButton()));
const fill = (i: number, name: string, birth = SUPPORTED) => {
  fireEvent.change(nickname(i), { target: { value: name } });
  fireEvent.change(year(i), { target: { value: birth } });
};
const draft = () => JSON.parse(localStorage.getItem('tzipur_children_draft') ?? 'null');

describe('Step4Children', () => {
  beforeEach(() => {
    requests.listChildren.mockReset().mockResolvedValue(list([familyChild('איתי', 'lion')]));
    actions.saveChild.mockReset().mockResolvedValue({ ok: true });
    actions.saveChildren.mockReset().mockResolvedValue({ ok: true });
    actions.skip.mockReset();
    actions.finish.mockReset();
    actions.report.mockReset();
  });

  it('shows a spinner until the family is loaded', async () => {
    let answer: (value: ChildrenList) => void = () => {};
    requests.listChildren.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderPage(<Step4Children online actions={actions} />, { path: '/register' });
    expect(screen.getByRole('status')).toHaveTextContent(t('register.loading'));
    expect(finishButton()).toBeDisabled();
    await act(async () => answer(list()));
    expect(screen.queryByRole('status')).toBeNull();
    expect(nickname()).toBeInTheDocument();
  });

  it('starts with one empty form and a figure the family does not use', async () => {
    await renderStep();
    expect(screen.getAllByLabelText(t('register.child.nickname'))).toHaveLength(1);
    expect(nickname()).toHaveValue('');
    expect(figureOf()).toBe(t('children.figures.fox'));
  });

  it('uses the built-in rules and figures when the family cannot be loaded', async () => {
    requests.listChildren.mockRejectedValue(new Error('offline'));
    await renderStep();
    expect(figureOf()).toBe(t('children.figures.lion'));
    expect(nickname()).toHaveAttribute('maxlength', '30');
  });

  describe('finishing without children', () => {
    it('finishes when nothing was filled in', async () => {
      await renderStep();
      await submit();
      expect(actions.finish).toHaveBeenCalledOnce();
      expect(actions.saveChildren).not.toHaveBeenCalled();
    });

    it('skips', async () => {
      await renderStep();
      fireEvent.click(skipButton());
      expect(actions.skip).toHaveBeenCalledOnce();
      expect(actions.saveChildren).not.toHaveBeenCalled();
    });
  });

  describe('validation', () => {
    it('shows a nickname error once the field is left, not while typing', async () => {
      await renderStep();
      fireEvent.change(nickname(), { target: { value: 'א' } });
      expect(screen.queryByText(t('register.errors.E40', { min: 2, max: 30 }))).toBeNull();
      fireEvent.blur(nickname());
      expect(nickname()).toHaveAccessibleDescription(t('register.errors.E40', { min: 2, max: 30 }));
    });

    it('shows its own error for a character a nickname may not hold', async () => {
      await renderStep();
      fireEvent.change(nickname(), { target: { value: 'נועה!' } });
      fireEvent.blur(nickname());
      expect(nickname()).toHaveAccessibleDescription(t('register.errors.E46'));
    });

    it('flags a nickname the family already has', async () => {
      await renderStep();
      fireEvent.change(nickname(), { target: { value: ' איתי ' } });
      fireEvent.blur(nickname());
      expect(nickname()).toHaveAccessibleDescription(t('register.errors.E41'));
    });

    it('flags an unsupported birth year as soon as it is picked', async () => {
      await renderStep();
      fireEvent.change(year(), { target: { value: TOO_YOUNG } });
      expect(year()).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByText(t('register.errors.E42', { from: YEAR - 9, to: YEAR - 4 }))).toBeInTheDocument();
    });

    it('shows every error on submit, focuses the first and saves nothing', async () => {
      await renderStep();
      fireEvent.change(nickname(), { target: { value: 'נ' } });
      await submit();
      expect(nickname()).toHaveAttribute('aria-invalid', 'true');
      expect(year()).toHaveAttribute('aria-invalid', 'true');
      expect(nickname()).toHaveFocus();
      expect(actions.saveChildren).not.toHaveBeenCalled();
    });
  });

  describe('saving', () => {
    it('sends the filled forms and ignores an empty extra one', async () => {
      await renderStep();
      fill(0, '  Noa  ');
      fireEvent.click(screen.getByRole('button', { name: t('register.child.girl') }));
      fireEvent.click(addButton()!);
      await submit();
      expect(actions.saveChildren).toHaveBeenCalledExactlyOnceWith([
        { child_nickname: 'Noa', birth_year: YEAR - 5, gender: 'girl', avatar_id: 'fox', interests: [] },
      ]);
    });

    it('disables the forms and both buttons while saving', async () => {
      let answer: (value: SaveOutcome) => void = () => {};
      actions.saveChildren.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      await renderStep();
      fill(0, 'נועה');
      await submit();
      expect(nickname()).toBeDisabled();
      expect(finishButton()).toBeDisabled();
      expect(skipButton()).toBeDisabled();
      await act(async () => answer({ ok: true }));
      expect(nickname()).toBeEnabled();
    });

    it('cannot finish offline, but can still skip', async () => {
      await renderStep({ online: false });
      expect(finishButton()).toBeDisabled();
      expect(skipButton()).toBeEnabled();
    });

    it('shows the server duplicates under their forms', async () => {
      actions.saveChildren.mockResolvedValue({ ok: false, error: 'E41', duplicates: ['NOA'] });
      await renderStep();
      fill(0, 'Noa');
      await submit();
      expect(nickname()).toHaveAccessibleDescription(t('register.errors.E41'));
      expect(nickname()).toHaveFocus();
      expect(actions.report).not.toHaveBeenCalled();
    });

    it('shows a toast for a duplicate it cannot place', async () => {
      actions.saveChildren.mockResolvedValue({ ok: false, error: 'E41' });
      await renderStep();
      fill(0, 'Noa');
      await submit();
      expect(await screen.findByText(t('register.errors.E41'))).toBeInTheDocument();
      expect(nickname()).not.toHaveAttribute('aria-invalid');
    });

    it('replaces the add button with the limit when the server says the family is full', async () => {
      actions.saveChildren.mockResolvedValue({ ok: false, error: 'E44' });
      await renderStep();
      fill(0, 'נועה');
      await submit();
      expect(addButton()).toBeNull();
      expect(screen.getByText(t('register.errors.E44', { n: 5 }))).toBeInTheDocument();
    });

    it('disables finishing for a minute after too many attempts', async () => {
      actions.saveChildren.mockResolvedValue({ ok: false, error: 'E03' });
      await renderStep();
      fill(0, 'נועה');
      await submit();
      expect(actions.report).toHaveBeenCalledWith('E03', expect.any(Function));
      expect(finishButton()).toBeDisabled();
    });

    it('reports other errors with a retry that saves again', async () => {
      actions.saveChildren.mockResolvedValueOnce({ ok: false, error: 'E45' });
      await renderStep();
      fill(0, 'נועה');
      await submit();
      expect(actions.report).toHaveBeenCalledWith('E45', expect.any(Function));
      await act(async () => actions.report.mock.calls[0][1]!());
      expect(actions.saveChildren).toHaveBeenCalledTimes(2);
    });
  });

  describe('saving one child (שמירת הילד/ה)', () => {
    it('shows the family already saved, each with a check', async () => {
      await renderStep();
      const saved = screen.getByRole('region', { name: t('register.step4.savedTitle') });
      expect(saved).toHaveTextContent('איתי');
    });

    it('saves this child, lists it with the family and keeps the step open', async () => {
      await renderStep();
      fill(0, 'נועה');
      expect(finishButton()).toHaveAccessibleName(t('register.step4.saveAndFinish'));
      await saveOne();
      expect(actions.saveChild).toHaveBeenCalledExactlyOnceWith({
        child_nickname: 'נועה', birth_year: YEAR - 5, avatar_id: 'fox', interests: [],
      });
      expect(actions.saveChildren).not.toHaveBeenCalled();
      expect(actions.finish).not.toHaveBeenCalled();
      expect(screen.getByRole('region', { name: t('register.step4.savedTitle') })).toHaveTextContent('נועה');
      expect(screen.queryByLabelText(t('register.child.nickname'))).toBeNull();
      expect(await screen.findByText(t('register.step4.saved', { name: 'נועה' }))).toBeInTheDocument();
      expect(addButton()).toHaveFocus();
      expect(draft()).toBeNull();
      expect(finishButton()).toHaveAccessibleName(t('register.step4.finish'));
    });

    it('then finishes without sending the saved child again', async () => {
      await renderStep();
      fill(0, 'נועה');
      await saveOne();
      await submit();
      expect(actions.saveChildren).not.toHaveBeenCalled();
      expect(actions.finish).toHaveBeenCalledOnce();
    });

    it('flags a second child with the nickname just saved', async () => {
      await renderStep();
      fill(0, 'נועה');
      await saveOne();
      fireEvent.click(addButton()!);
      fill(0, 'נועה');
      fireEvent.blur(nickname());
      expect(nickname()).toHaveAccessibleDescription(t('register.errors.E41'));
    });

    it('waits until the form holds something to save', async () => {
      await renderStep();
      expect(saveButtons()[0]).toBeDisabled();
      fireEvent.change(nickname(), { target: { value: 'נ' } });
      expect(saveButtons()[0]).toBeEnabled();
    });

    it("shows only this form's errors and saves nothing", async () => {
      await renderStep();
      fireEvent.click(addButton()!);
      fireEvent.change(nickname(1), { target: { value: 'נ' } });
      await saveOne(1);
      expect(year(1)).toHaveAttribute('aria-invalid', 'true');
      expect(nickname(1)).toHaveAttribute('aria-invalid', 'true');
      expect(nickname(0)).not.toHaveAttribute('aria-invalid');
      expect(nickname(1)).toHaveFocus();
      expect(actions.saveChild).not.toHaveBeenCalled();
    });

    it('keeps the other forms and moves to the next one', async () => {
      await renderStep();
      fill(0, 'נועה');
      fireEvent.click(addButton()!);
      fill(1, 'Dan');
      await saveOne(0);
      expect(screen.getAllByLabelText(t('register.child.nickname'))).toHaveLength(1);
      expect(nickname()).toHaveValue('Dan');
      expect(nickname()).toHaveFocus();
      expect(draft().children).toHaveLength(1);
    });

    it('reports a failure with a retry, and keeps the form', async () => {
      actions.saveChild.mockResolvedValueOnce({ ok: false, error: 'E45' });
      await renderStep();
      fill(0, 'נועה');
      await saveOne();
      expect(actions.report).toHaveBeenCalledWith('E45', expect.any(Function));
      expect(nickname()).toHaveValue('נועה');
      await act(async () => actions.report.mock.calls[0][1]!());
      expect(actions.saveChild).toHaveBeenCalledTimes(2);
    });

    it('cannot save offline', async () => {
      await renderStep({ online: false });
      fill(0, 'נועה');
      expect(saveButtons()[0]).toBeDisabled();
    });
  });

  describe('adding children', () => {
    it('adds a form with another free figure and focuses its nickname', async () => {
      await renderStep();
      fireEvent.click(addButton()!);
      expect(screen.getAllByLabelText(t('register.child.nickname'))).toHaveLength(2);
      expect(nickname(1)).toHaveFocus();
      expect(figureOf(1)).toBe(t('children.figures.owl'));
    });

    it('stops at the family limit', async () => {
      requests.listChildren.mockResolvedValue(list([familyChild('איתי', 'lion')], { max_children: 2 }));
      await renderStep();
      expect(addButton()).toBeNull();
      expect(screen.getByText(t('register.errors.E44', { n: 2 }))).toBeInTheDocument();
    });

    it('shows no form when the family is already full', async () => {
      requests.listChildren.mockResolvedValue(list([familyChild('איתי', 'lion')], { max_children: 1 }));
      await renderStep();
      expect(screen.queryByLabelText(t('register.child.nickname'))).toBeNull();
      await submit();
      expect(actions.finish).toHaveBeenCalledOnce();
    });
  });

  describe('the device draft', () => {
    it('keeps every change, and forgets it once the forms are empty again', async () => {
      await renderStep();
      fireEvent.change(nickname(), { target: { value: 'נועה' } });
      expect(draft().children).toEqual([expect.objectContaining({ nickname: 'נועה', avatar_id: 'fox' })]);
      fireEvent.change(nickname(), { target: { value: '' } });
      expect(draft()).toBeNull();
    });

    it('brings the draft back', async () => {
      deviceStore.setChildrenDraft([{ avatar_id: 'owl', nickname: 'נועה', birth_year: YEAR - 5, gender: 'girl', interests: [] }]);
      await renderStep();
      expect(nickname()).toHaveValue('נועה');
      expect(year()).toHaveValue(SUPPORTED);
      expect(figureOf()).toBe(t('children.figures.owl'));
    });

    it('does not bring back an expired draft', async () => {
      deviceStore.setChildrenDraft([{ nickname: 'נועה' }], Date.now() - 8 * 24 * 60 * 60 * 1000);
      await renderStep();
      expect(nickname()).toHaveValue('');
    });
  });
});
