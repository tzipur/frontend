import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Sheet from './Sheet';

function renderSheet(props: Partial<React.ComponentProps<typeof Sheet>> = {}) {
  const onClose = vi.fn();
  render(
    <Sheet labelledBy="sheet-title" onClose={onClose} {...props}>
      <h2 id="sheet-title">מיון וסינון</h2>
      <button type="button">הצגה</button>
    </Sheet>,
  );
  return { onClose, sheet: screen.getByRole(props.role ?? 'dialog') };
}

const at = (clientY: number) => ({ touches: [{ identifier: 1, clientX: 50, clientY }] });

/** A one-finger pull from y=100, `distance` pixels down (negative: up). */
function pull(sheet: HTMLElement, distance: number) {
  fireEvent.touchStart(sheet, at(100));
  fireEvent.touchMove(sheet, at(100 + distance / 2));
  fireEvent.touchMove(sheet, at(100 + distance));
}
const letGo = (sheet: HTMLElement) => fireEvent.touchEnd(sheet, { touches: [] });

describe('Sheet: swiping a bottom sheet down (LIB 3.4)', () => {
  it('follows the finger, and closes when let go far enough down', () => {
    const { onClose, sheet } = renderSheet();
    pull(sheet, 150);
    expect(sheet.style.transform).toBe('translateY(150px)');
    expect(onClose).not.toHaveBeenCalled();
    letGo(sheet);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('slides back after a short pull, and after a pull up', () => {
    const { onClose, sheet } = renderSheet();
    pull(sheet, 20);
    letGo(sheet);
    expect(sheet.style.transform).toBe('');
    pull(sheet, -80);
    expect(sheet.style.transform).toBe('');
    letGo(sheet);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('slides back when the touch is cancelled', () => {
    const { onClose, sheet } = renderSheet();
    pull(sheet, 200);
    fireEvent.touchCancel(sheet, { touches: [] });
    expect(sheet.style.transform).toBe('');
    expect(onClose).not.toHaveBeenCalled();
  });

  it("doesn't start when the sheet is scrolled down: that finger scrolls it", () => {
    const { onClose, sheet } = renderSheet();
    Object.defineProperty(sheet, 'scrollTop', { configurable: true, value: 40 });
    pull(sheet, 200);
    letGo(sheet);
    expect(sheet.style.transform).toBe('');
    expect(onClose).not.toHaveBeenCalled();
  });

  it("doesn't close while a call runs", () => {
    const { onClose, sheet } = renderSheet({ busy: true });
    pull(sheet, 200);
    letGo(sheet);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a confirmation dialog in the middle of the screen ignores it', () => {
    const { onClose, sheet } = renderSheet({ variant: 'center', role: 'alertdialog' });
    pull(sheet, 200);
    letGo(sheet);
    expect(sheet.style.transform).toBe('');
    expect(onClose).not.toHaveBeenCalled();
  });
});
