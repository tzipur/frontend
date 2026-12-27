import { useState } from 'react';

/**
 * LIB 2.5: story pictures come as links signed for one hour. When a link fails
 * to load, ask once for fresh ones (`onExpired` fetches the list or the story
 * again, which signs again); a second failure shows the placeholder.
 *
 * Returns the src to show, or null for the placeholder, and the img's onError.
 * One hook per picture: the retry is counted per picture, not per screen.
 */
export function useSignedImage(src: string | null | undefined, onExpired: () => void) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const shown = src && !gaveUp && src !== failedSrc ? src : null;
  const onError = () => {
    if (failedSrc === null) {
      setFailedSrc(src ?? '');
      onExpired();
    } else {
      setGaveUp(true);
    }
  };
  return { src: shown, onError };
}
