import type { KeyboardEvent } from 'react';

const TABBABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex="0"]';

/** What Tab moves through, in page order. A radio group counts once: its checked radio, else its first. */
export function tabbables(root: HTMLElement): HTMLElement[] {
  const all = [...root.querySelectorAll<HTMLElement>(TABBABLE)];
  const isRadio = (element: HTMLElement): element is HTMLInputElement =>
    element instanceof HTMLInputElement && element.type === 'radio';
  const groups = new Set<string>();
  const result: HTMLElement[] = [];
  for (const element of all) {
    if (!isRadio(element)) {
      result.push(element);
    } else if (!groups.has(element.name)) {
      groups.add(element.name);
      const group = all.filter((other): other is HTMLInputElement => isRadio(other) && other.name === element.name);
      result.push(group.find((radio) => radio.checked) ?? group[0]);
    }
  }
  return result;
}

/** Keeps Tab and Shift+Tab inside `root`, wrapping at both ends. */
export function trapTab(event: KeyboardEvent<HTMLElement>, root: HTMLElement | null) {
  if (event.key !== 'Tab' || !root) return;
  const tabbable = tabbables(root);
  const first = tabbable[0];
  const last = tabbable[tabbable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}
