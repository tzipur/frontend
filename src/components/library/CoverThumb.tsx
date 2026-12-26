import { useState } from 'react';
import { generateUniqueGradient } from '../../lib/coverGradient';

interface Props {
  story: { story_id: string; cover_image_url?: string | null };
  /** Size and shape, as Tailwind classes. */
  className: string;
}

/** A story's cover, or its gradient when it has none or the image fails. Decorative: the title names the card (LIB 3.8). */
export default function CoverThumb({ story, className }: Props) {
  const [failed, setFailed] = useState(false);
  if (story.cover_image_url && !failed) {
    return (
      <img
        src={story.cover_image_url}
        alt=""
        loading="lazy"
        decoding="async"
        className={`${className} object-cover`}
        onError={() => setFailed(true)}
      />
    );
  }
  return <span aria-hidden="true" className={`block ${className}`} style={{ backgroundImage: generateUniqueGradient(story.story_id) }} />;
}
