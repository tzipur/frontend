import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { loadScorer, type Score, type Scorer } from '../lib/passwordStrength';

/**
 * Starts loading the checker on mount and scores the password as it's typed.
 * Null for an empty password, while the checker loads, or if it failed to load.
 */
export function usePasswordStrength(password: string, userInputs: string[]): Score | null {
  const [scorer, setScorer] = useState<Scorer | null>(null);

  useEffect(() => {
    let mounted = true;
    loadScorer().then(
      (loaded) => {
        if (mounted) setScorer(() => loaded);
      },
      // Without the checker the rules alone apply, so there's nothing to show.
      () => {},
    );
    return () => {
      mounted = false;
    };
  }, []);

  // Typing stays responsive while a long password is scored.
  const deferred = useDeferredValue(password);
  return useMemo(() => (scorer && deferred ? scorer(deferred, userInputs) : null), [scorer, deferred, userInputs]);
}
