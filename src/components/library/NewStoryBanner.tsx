import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';

interface Props {
  label: string;
  /** The child Create opens with (GEN 26); none on the library and the general shelf. */
  childId?: string;
}

/** The library's and a shelf's banner: a new story, for this shelf's child when it has one. */
export default function NewStoryBanner({ label, childId }: Props) {
  return (
    <Link
      to="/create"
      state={childId ? { childId } : undefined}
      className="flex items-center justify-between gap-3 rounded-2xl bg-tzipur-sky px-4 py-3 text-white shadow-md transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tzipur-sky dark:text-white/90"
    >
      <span className="font-serif text-[1.05rem] font-bold">{label}</span>
      <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20">
        <Plus size={18} />
      </span>
    </Link>
  );
}
