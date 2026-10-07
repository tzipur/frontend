import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { t } from '../../../test/renderPage';
import { defaultChildRules } from '../../../lib/children';
import type { ChildDraft, ChildErrors } from '../lib/validation';
import ChildForm from './ChildForm';

const rules = defaultChildRules(new Date('2026-06-01T12:00:00Z'));
const years = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014];
const IDS = ['lion', 'fox', 'owl'];

function Harness({
  initial,
  errors = {},
  disabled,
  onNicknameBlur = () => {},
  onChange,
}: {
  initial?: Partial<ChildDraft>;
  errors?: ChildErrors;
  disabled?: boolean;
  onNicknameBlur?: () => void;
  onChange?: (child: ChildDraft) => void;
}) {
  const [child, setChild] = useState<ChildDraft>({
    avatar_id: 'lion',
    nickname: '',
    birth_year: null,
    gender: null,
    interests: [],
    ...initial,
  });
  return (
    <div dir="rtl">
      <ChildForm
        index={0}
        child={child}
        rules={rules}
        avatarIds={IDS}
        years={years}
        errors={errors}
        disabled={disabled}
        onChange={(next) => {
          onChange?.(next);
          setChild(next);
        }}
        onNicknameBlur={onNicknameBlur}
      />
    </div>
  );
}

const nickname = () => screen.getByLabelText(t('register.child.nickname'));
const year = () => screen.getByLabelText(t('register.child.birthYear'));
const interestInput = () => screen.getByRole('textbox', { name: t('register.child.interest') });
const addInterestButton = () => screen.getByRole('button', { name: t('register.child.addInterest') });
const chips = () => within(screen.getByRole('list')).queryAllByRole('listitem').map((item) => item.textContent);
const gender = (key: string) => screen.getByRole('button', { name: t(`register.child.${key}`) });

describe('ChildForm', () => {
  describe('nickname', () => {
    it('is limited to the longest allowed nickname', () => {
      render(<Harness />);
      expect(nickname()).toHaveAttribute('maxlength', '30');
    });

    it('blurs on Enter instead of submitting, and reports the blur', () => {
      const onNicknameBlur = vi.fn();
      render(<Harness onNicknameBlur={onNicknameBlur} />);
      nickname().focus();
      fireEvent.keyDown(nickname(), { key: 'Enter' });
      expect(nickname()).not.toHaveFocus();
      expect(onNicknameBlur).toHaveBeenCalled();
    });

    it('shows its error with the rule values and links it to the field', () => {
      render(<Harness errors={{ nickname: 'E40' }} />);
      expect(nickname()).toHaveAttribute('aria-invalid', 'true');
      expect(nickname()).toHaveAccessibleDescription(t('register.errors.E40', { min: 2, max: 30 }));
    });

    it('has no error state when valid', () => {
      render(<Harness />);
      expect(nickname()).not.toHaveAttribute('aria-invalid');
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  describe('birth year', () => {
    it('offers a disabled placeholder and the years', () => {
      render(<Harness />);
      const options = within(year()).getAllByRole('option');
      expect(options[0]).toHaveTextContent(t('register.child.choose'));
      expect(options[0]).toBeDisabled();
      expect(options.slice(1).map((o) => o.textContent)).toEqual(years.map(String));
    });

    it('stores the chosen year as a number', () => {
      const onChange = vi.fn();
      render(<Harness onChange={onChange} />);
      fireEvent.change(year(), { target: { value: '2020' } });
      expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ birth_year: 2020 }));
    });

    it('shows E42 with the supported range', () => {
      render(<Harness initial={{ birth_year: 2024 }} errors={{ birth_year: 'E42' }} />);
      expect(year()).toHaveAccessibleDescription(t('register.errors.E42', { from: 2017, to: 2022 }));
    });
  });

  describe('gender', () => {
    it('is optional: a second tap clears it', () => {
      render(<Harness />);
      expect(gender('girl')).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(gender('girl'));
      expect(gender('girl')).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(gender('boy'));
      expect(gender('girl')).toHaveAttribute('aria-pressed', 'false');
      expect(gender('boy')).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(gender('boy'));
      expect(gender('boy')).toHaveAttribute('aria-pressed', 'false');
    });
  });

  describe('interests', () => {
    it('adds an interest with the button, Enter or leaving the field', () => {
      render(<Harness />);
      fireEvent.change(interestInput(), { target: { value: 'ציור' } });
      fireEvent.click(addInterestButton());
      fireEvent.change(interestInput(), { target: { value: 'חלל' } });
      fireEvent.keyDown(interestInput(), { key: 'Enter' });
      fireEvent.change(interestInput(), { target: { value: 'ים' } });
      fireEvent.blur(interestInput());
      expect(chips()).toEqual(['ציור', 'חלל', 'ים']);
      expect(interestInput()).toHaveValue('');
    });

    it('ends an interest at a comma, since they are stored comma-joined', () => {
      render(<Harness />);
      fireEvent.change(interestInput(), { target: { value: 'ציור,חלל,ים' } });
      expect(chips()).toEqual(['ציור', 'חלל']);
      expect(interestInput()).toHaveValue('ים');
    });

    it('does not add an empty or repeated interest', () => {
      render(<Harness initial={{ interests: ['Lego'] }} />);
      expect(addInterestButton()).toBeDisabled();
      fireEvent.change(interestInput(), { target: { value: '   ' } });
      expect(addInterestButton()).toBeDisabled();
      fireEvent.change(interestInput(), { target: { value: 'LEGO' } });
      fireEvent.click(addInterestButton());
      expect(chips()).toEqual(['Lego']);
    });

    it('stops at the limit and says so', () => {
      render(<Harness initial={{ interests: ['ציור', 'חלל'] }} />);
      expect(interestInput()).toHaveAccessibleDescription(t('register.child.interestsHint', { n: 3 }));
      fireEvent.change(interestInput(), { target: { value: 'ים' } });
      fireEvent.click(addInterestButton());
      expect(interestInput()).toBeDisabled();
      expect(addInterestButton()).toBeDisabled();
      expect(interestInput()).toHaveAccessibleDescription(t('register.errors.E43', { n: 3 }));
    });

    it('removes an interest', () => {
      render(<Harness initial={{ interests: ['ציור', 'חלל'] }} />);
      fireEvent.click(screen.getByRole('button', { name: t('register.child.removeInterest', { name: 'ציור' }) }));
      expect(chips()).toEqual(['חלל']);
    });
  });

  describe('figure', () => {
    const figureButton = (name?: string) =>
      screen.getByRole('button', {
        name: name ? t('register.child.changeFigureFor', { name }) : t('register.child.changeFigure'),
      });

    it('names the current figure and the child', () => {
      render(<Harness initial={{ nickname: ' נועה ' }} />);
      expect(figureButton('נועה')).toHaveAccessibleDescription(t('children.figures.lion'));
      expect(figureButton('נועה')).toHaveAttribute('aria-haspopup', 'dialog');
    });

    it('changes the figure through the picker and returns focus', () => {
      render(<Harness />);
      fireEvent.click(figureButton());
      fireEvent.click(screen.getByRole('radio', { name: t('children.figures.owl') }));
      fireEvent.click(screen.getByRole('button', { name: t('register.figurePicker.save') }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(figureButton()).toHaveAccessibleDescription(t('children.figures.owl'));
      expect(figureButton()).toHaveFocus();
    });

    it('keeps the figure when the picker is closed', () => {
      render(<Harness />);
      fireEvent.click(figureButton());
      fireEvent.click(screen.getByRole('radio', { name: t('children.figures.owl') }));
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(figureButton()).toHaveAccessibleDescription(t('children.figures.lion'));
      expect(figureButton()).toHaveFocus();
    });
  });

  it('disables every field while saving', () => {
    render(<Harness disabled />);
    expect(nickname().closest('fieldset')).toBeDisabled();
    expect(nickname()).toBeDisabled();
    expect(year()).toBeDisabled();
  });
});
