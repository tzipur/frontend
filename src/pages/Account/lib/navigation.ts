import type { NavigateFunction } from 'react-router-dom';
import { historyIndex } from '../../../layouts/shell';

/**
 * Back to My account (08), which opened this screen: `steps` entries back,
 * so 08 isn't stacked twice. Opened from a link, 08 replaces the screen.
 */
export function backToAccount(navigate: NavigateFunction, steps = 1) {
  if (historyIndex() >= steps) navigate(-steps);
  else navigate('/account', { replace: true });
}
