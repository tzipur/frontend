import { useEffect, useRef } from 'react';

/** Moves focus to the step heading when the step opens, so screen readers announce the new step (REG 3.1). */
export function useHeadingFocus() {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return ref;
}
