import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ShelfPicker from './ShelfPicker';
import { t } from '../test/renderPage';

const child = (id: string, nickname: string) => ({ child_user_id: id, child_nickname: nickname, avatar_id: 'lion' });
const shelves = [child('c1', 'נועה'), child('c2', 'יואב')];

function renderPicker(props: Partial<React.ComponentProps<typeof ShelfPicker>> = {}) {
  const onPick = vi.fn();
  const onClose = vi.fn();
  render(
    <MemoryRouter>
      <button type="button">opener</button>
      <ShelfPicker mode="save" storyTitle="הציפור" shelves={shelves} onPick={onPick} onClose={onClose} {...props} />
    </MemoryRouter>,
  );
  return { onPick, onClose };
}
const option = (label: string) => screen.getByLabelText(new RegExp(label));
const childOption = (name: string) => option(t('library.shelf.childTitle', { name }));
const generalOption = () => option(t('library.shelf.generalTitle'));

describe('ShelfPicker (22)', () => {
  it("lists every child's shelf, then the general one, under the question and the story's title", () => {
    renderPicker();
    const dialog = screen.getByRole('dialog', { name: t('library.picker.saveTitle') });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveTextContent('הציפור');
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getAllByRole('radio')[2]).toBe(generalOption());
  });

  it('the button waits for a choice, then sends it', () => {
    const { onPick } = renderPicker();
    const button = screen.getByRole('button', { name: t('library.picker.save') });
    expect(button).toBeDisabled();
    fireEvent.click(childOption('יואב'));
    fireEvent.click(button);
    expect(onPick).toHaveBeenCalledWith('c2');
  });

  it('the general shelf is sent as null', () => {
    const { onPick } = renderPicker();
    fireEvent.click(generalOption());
    fireEvent.click(screen.getByRole('button', { name: t('library.picker.save') }));
    expect(onPick).toHaveBeenCalledWith(null);
  });

  it('in move mode the current shelf is marked and cannot be picked', () => {
    renderPicker({ mode: 'move', current: 'c1' });
    expect(screen.getByRole('dialog', { name: t('library.picker.moveTitle') })).toBeInTheDocument();
    expect(childOption('נועה')).toBeDisabled();
    expect(screen.getByText(t('library.picker.current'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('library.picker.move') })).toBeDisabled();
  });

  it('a current general shelf is the one disabled', () => {
    renderPicker({ mode: 'move', current: null });
    expect(generalOption()).toBeDisabled();
    expect(childOption('נועה')).toBeEnabled();
  });

  it('moving with no children offers to add one instead', () => {
    renderPicker({ mode: 'move', current: null, shelves: [] });
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('library.addChild') })).toHaveAttribute('href', '/children?new=1');
  });

  it('saving with no children still offers the general shelf', () => {
    renderPicker({ shelves: [] });
    expect(screen.getAllByRole('radio')).toEqual([generalOption()]);
  });

  it('opens on the first shelf and gives focus back when it closes', () => {
    const opener = () => screen.getByRole('button', { name: 'opener' });
    const onPick = vi.fn();
    // Mounted after the opener has focus, as when a button opens it.
    const view = render(
      <MemoryRouter>
        <button type="button">opener</button>
      </MemoryRouter>,
    );
    opener().focus();
    view.rerender(
      <MemoryRouter>
        <button type="button">opener</button>
        <ShelfPicker mode="save" shelves={shelves} onPick={onPick} onClose={vi.fn()} />
      </MemoryRouter>,
    );
    expect(childOption('נועה')).toHaveFocus();
    view.rerender(
      <MemoryRouter>
        <button type="button">opener</button>
      </MemoryRouter>,
    );
    expect(opener()).toHaveFocus();
  });

  it('Tab stays inside: from the button back to the shelves, and back again', () => {
    renderPicker();
    fireEvent.click(childOption('נועה'));
    const button = screen.getByRole('button', { name: t('library.picker.save') });
    button.focus();
    fireEvent.keyDown(button, { key: 'Tab' });
    expect(childOption('נועה')).toHaveFocus();
    fireEvent.keyDown(childOption('נועה'), { key: 'Tab', shiftKey: true });
    expect(button).toHaveFocus();
  });

  it('Escape and the backdrop close it', () => {
    const { onClose } = renderPicker();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByTestId('shelf-picker-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('a click inside the sheet does not close it, nor the backdrop while busy', () => {
    const { onClose } = renderPicker({ busy: true });
    fireEvent.click(screen.getByRole('dialog'));
    fireEvent.click(screen.getByTestId('shelf-picker-backdrop'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: t('library.picker.save') })).toBeDisabled();
  });

  it('Escape waits while busy', () => {
    const { onClose } = renderPicker({ busy: true });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('duplicate mode asks where the copy goes, with the current shelf disabled', () => {
    const { onPick } = renderPicker({ mode: 'duplicate', current: 'c1' });
    expect(screen.getByRole('dialog')).toHaveAccessibleName(t('library.picker.duplicateTitle'));
    expect(childOption('נועה')).toBeDisabled();
    fireEvent.click(childOption('יואב'));
    fireEvent.click(screen.getByRole('button', { name: t('library.picker.duplicate') }));
    expect(onPick).toHaveBeenCalledWith('c2');
  });

  it('duplicating with no children offers to add one instead', () => {
    renderPicker({ mode: 'duplicate', shelves: [], current: null });
    expect(screen.getByRole('link', { name: t('library.addChild') })).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });
});
