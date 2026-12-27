import { useQueryClient } from '@tanstack/react-query';
import { generateUniqueGradient } from '../../lib/coverGradient';
import { useSignedImage } from '../../lib/useSignedImage';

interface Props {
  story: { story_id: string; cover_image_url?: string | null };
  /** Size and shape, as Tailwind classes. */
  className: string;
}

/**
 * A story's cover, or its gradient when it has none. Decorative: the title names the card (LIB 3.8).
 * Covers come from the list (4.1), signed for an hour: a cover that fails fetches the list
 * again once, and a second failure shows the gradient (2.5).
 */
export default function CoverThumb({ story, className }: Props) {
  const queryClient = useQueryClient();
  const cover = useSignedImage(story.cover_image_url, () => {
    // Many covers fail together when the links expire: one fetch serves them all.
    void queryClient.invalidateQueries({ queryKey: ['libraryStories'] }, { cancelRefetch: false });
  });
  if (cover.src) {
    return (
      <img
        src={cover.src}
        alt=""
        loading="lazy"
        decoding="async"
        className={`${className} object-cover`}
        onError={cover.onError}
      />
    );
  }
  return <span aria-hidden="true" className={`block ${className}`} style={{ backgroundImage: generateUniqueGradient(story.story_id) }} />;
}
