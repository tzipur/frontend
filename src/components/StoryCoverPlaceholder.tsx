import { BookOpen, Sparkles } from 'lucide-react';
import { generateUniqueGradient } from '../lib/coverGradient';

interface StoryCoverPlaceholderProps {
  /**
   * Seeds the gradient, so one story keeps the same colors across screens.
   * Optional because GET /users/me/stories/{id} returns no story_id -- those
   * stories all share the one zero-seed gradient rather than crashing.
   */
  seed?: string;
  iconSize?: number;
}

/**
 * Stands in for a story cover when the backend gave us no URL, or the one it
 * gave us failed to load. Deliberately generated rather than a bundled image:
 * the cover art is the backend's to serve, and a per-story gradient degrades
 * more gracefully than shipping one picture for every story.
 */
export function StoryCoverPlaceholder({ seed, iconSize = 48 }: StoryCoverPlaceholderProps) {
  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center p-4 text-center"
      style={{ backgroundImage: generateUniqueGradient(seed) }}
    >
      <Sparkles size={Math.round(iconSize * 0.75)} className="text-white/80 mb-2 drop-shadow-sm" />
      <BookOpen size={iconSize} className="text-white/60 drop-shadow-sm" />
    </div>
  );
}
