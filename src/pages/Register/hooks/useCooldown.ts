import { useCallback, useEffect, useRef, useState } from 'react';

/** After E-03 the button that failed stays disabled for 60 seconds. */
export function useCooldown(ms = 60_000) {
  const [coolingDown, setCoolingDown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const start = useCallback(() => {
    clearTimeout(timer.current);
    setCoolingDown(true);
    timer.current = setTimeout(() => setCoolingDown(false), ms);
  }, [ms]);

  return { coolingDown, start };
}
