import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { StorySummary } from '../../api/stories';
import CoverThumb from './CoverThumb';

/** How many covers a shelf row shows (LIB 3.2). */
const COVERS = 3;

interface Props {
  to: string;
  icon: ReactNode;
  title: string;
  line: string;
  stories: StorySummary[];
}

/** One shelf on the library (05): its figure or icon, its name and count, and up to three covers. */
export default function ShelfRow({ to, icon, title, line, stories }: Props) {
  return (
    <li>
      <Link
        to={to}
        className="flex min-h-16 items-center gap-3 rounded-2xl border border-tzipur-border bg-tzipur-surface p-3 transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tzipur-sky"
      >
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tzipur-sand text-xl">
          {icon}
        </span>
        <span className="flex min-w-0 flex-1 flex-col text-start">
          <span className="font-bold text-tzipur-brown">{title}</span>
          <span className="text-xs text-tzipur-muted">{line}</span>
        </span>
        {stories.length > 0 && (
          <span aria-hidden="true" dir="ltr" className="flex shrink-0 gap-1">
            {stories.slice(0, COVERS).map((story) => (
              <CoverThumb key={story.story_id} story={story} className="h-[30px] w-[22px] rounded-[5px]" />
            ))}
          </span>
        )}
      </Link>
    </li>
  );
}
