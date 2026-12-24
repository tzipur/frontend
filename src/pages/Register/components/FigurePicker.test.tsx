import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { t } from '../../../test/renderPage';
import FigurePicker from './FigurePicker';

const IDS = ['lion', 'dolphin', 'fox', 'owl', 'turtle', 'rabbit', 'bear', 'unicorn'];
const figure = (id: string) => screen.getByRole('radio', { name: t(`children.figures.${id}`) });

function renderPicker({ value = 'fox', name = 'נועה', dir = 'rtl' } = {}) {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(
    <div dir={dir}>
      <FigurePicker ids={IDS} value={value} name={name} onSave={onSave} onClose={onClose} />
    </div>,
  );
  return { onSave, onClose };
}

describe('FigurePicker', () => {
  it('is a modal dialog named for the child', () => {
    renderPicker();
    expect(screen.getByRole('dialog', { name: t('register.figurePicker.titleFor', { name: 'נועה' }) })).toHaveAttribute(
      'aria-modal',
      'true',
    );
  });

  it('has a plain title when the child has no nickname yet', () => {
    renderPicker({ name: '' });
    expect(screen.getByRole('dialog', { name: t('register.figurePicker.title') })).toBeInTheDocument();
  });

  it('starts on the current figure, focused', () => {
    renderPicker();
    expect(figure('fox')).toHaveAttribute('aria-checked', 'true');
    expect(figure('fox')).toHaveFocus();
    expect(figure('lion')).toHaveAttribute('tabindex', '-1');
  });

  it('starts on the first figure when the current one is not offered', () => {
    renderPicker({ value: 'dragon' });
    expect(figure('lion')).toHaveAttribute('aria-checked', 'true');
  });

  it('saves the chosen figure only on שמירה', () => {
    const { onSave } = renderPicker();
    fireEvent.click(figure('owl'));
    expect(onSave).not.toHaveBeenCalled();
    expect(figure('owl')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('button', { name: t('register.figurePicker.save') }));
    expect(onSave).toHaveBeenCalledExactlyOnceWith('owl');
  });

  it('moves with the arrow keys, mirrored in RTL and wrapping around', () => {
    renderPicker({ value: 'lion' });
    fireEvent.keyDown(figure('lion'), { key: 'ArrowLeft' });
    expect(figure('dolphin')).toHaveFocus();
    expect(figure('dolphin')).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(figure('dolphin'), { key: 'ArrowRight' });
    fireEvent.keyDown(figure('lion'), { key: 'ArrowRight' });
    expect(figure('unicorn')).toHaveFocus();
    fireEvent.keyDown(figure('unicorn'), { key: 'ArrowUp' });
    expect(figure('owl')).toHaveFocus();
    fireEvent.keyDown(figure('owl'), { key: 'ArrowDown' });
    expect(figure('unicorn')).toHaveFocus();
  });

  it('moves the other way in LTR', () => {
    renderPicker({ value: 'lion', dir: 'ltr' });
    fireEvent.keyDown(figure('lion'), { key: 'ArrowRight' });
    expect(figure('dolphin')).toHaveFocus();
  });

  it('ignores other keys', () => {
    renderPicker();
    fireEvent.keyDown(figure('fox'), { key: 'a' });
    expect(figure('fox')).toHaveAttribute('aria-checked', 'true');
  });

  it('closes on Escape without saving', () => {
    const { onClose, onSave } = renderPicker();
    fireEvent.keyDown(figure('fox'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('closes on a tap outside the dialog, but not inside it', () => {
    const { onClose } = renderPicker();
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('figure-backdrop'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps Tab inside the dialog', () => {
    renderPicker();
    const save = screen.getByRole('button', { name: t('register.figurePicker.save') });
    save.focus();
    fireEvent.keyDown(save, { key: 'Tab' });
    expect(figure('fox')).toHaveFocus();
    fireEvent.keyDown(figure('fox'), { key: 'Tab', shiftKey: true });
    expect(save).toHaveFocus();
  });
});
