import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, Plus, User } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useFamilyChildren, useLibraryStories } from '../../api';
import type { StorySummary } from '../../api/stories';
import { figureArt } from '../../lib/children';
import { generateUniqueGradient } from '../../lib/coverGradient';
import { useHeadingFocus } from '../Register/hooks/useHeadingFocus';
import { useSaveIntent } from './useSaveIntent';

/** How many covers and figures a card shows (LIB 3.1). */
const PREVIEW_COUNT = 3;

/**
 * Main page (18, LIB 3.1): a registered parent's home. New story, the library
 * and my account. Sign-in, registration and every app open land here, with the
 * toast of the step that led here (shown by the app-wide toaster).
 */
export default function MainPage() {
  const { t } = useTranslation();
  const heading = useHeadingFocus();
  const { userId } = useAuth();
  // The list and the children load in parallel. If the list fails, the library card shows
  // without its counts (LIB E-50); if the children fail, no figures.
  const library = useLibraryStories(userId);
  const family = useFamilyChildren();
  const intent = useSaveIntent(library.data, family.isSuccess ? family.data.children : family.isError ? [] : undefined);

  const stories = library.data?.stories;
  const readyCount = library.data?.ready.length ?? 0;
  // "11 סיפורים · 2 מוכנים לקריאה": saved, then ready, each left out at zero.
  const parts = [
    stories?.length ? t('main.library.count', { count: stories.length }) : null,
    readyCount ? t('main.library.ready', { count: readyCount }) : null,
  ].filter(Boolean);
  const libraryLine = library.data ? (parts.length ? parts.join(' · ') : t('main.library.empty')) : undefined;
  const figures = family.data?.children.slice(0, PREVIEW_COUNT) ?? [];

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      <div className="flex flex-col gap-3 px-5 pt-4 pb-6">
        <h1 ref={heading} tabIndex={-1} className="text-[1.3rem] font-bold text-tzipur-brown text-start outline-none">
          {t('main.title')}
        </h1>

        <Link
          to="/create"
          className="flex items-center justify-between gap-3 rounded-2xl bg-tzipur-sky px-4 py-[18px] text-white shadow-md transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tzipur-sky dark:text-white/90"
        >
          <span className="flex flex-col text-start">
            <span className="font-serif text-[1.2rem] font-bold">{t('main.create.title')}</span>
            <span className="text-xs opacity-90">{t('main.create.subtitle')}</span>
          </span>
          <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20">
            <Plus size={18} />
          </span>
        </Link>

        <DoorCard
          to="/library"
          icon={<BookOpen size={22} />}
          title={t('main.library.title')}
          line={libraryLine}
          aside={stories?.length ? <Covers stories={stories.slice(0, PREVIEW_COUNT)} /> : null}
        />

        {/* My account (08, PROF) isn't built yet; the profile page stands in for it. */}
        <DoorCard
          to="/profile"
          icon={<User size={22} />}
          title={t('main.account.title')}
          line={t('main.account.subtitle')}
          aside={
            figures.length ? (
              <span aria-hidden="true" className="flex">
                {figures.map((child, i) => (
                  <span
                    key={child.child_user_id || i}
                    className={`flex h-[30px] w-[30px] items-center justify-center rounded-full bg-tzipur-sand text-[17px] ring-2 ring-tzipur-surface ${i ? '-ms-3' : ''}`}
                  >
                    {figureArt(child.avatar_id)}
                  </span>
                ))}
              </span>
            ) : null
          }
        />
      </div>
      {intent.picker}
    </div>
  );
}

interface DoorCardProps {
  to: string;
  icon: ReactNode;
  title: string;
  line?: string;
  /** Decorative previews at the far side: covers or figures. */
  aside: ReactNode;
}

/** One of the page's doors: an icon, a title with its line, and a preview. */
function DoorCard({ to, icon, title, line, aside }: DoorCardProps) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-[18px] border border-tzipur-border bg-tzipur-surface p-3.5 transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tzipur-sky"
    >
      <span
        aria-hidden="true"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-tzipur-sky/15 bg-tzipur-sky/10 text-tzipur-sky"
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col text-start">
        <span className="text-[0.95rem] font-bold text-tzipur-brown">{title}</span>
        {line && <span className="text-xs text-tzipur-muted">{line}</span>}
      </span>
      {aside}
    </Link>
  );
}

/** The newest saved stories' covers, small. A missing or broken cover shows the story's gradient. */
function Covers({ stories }: { stories: StorySummary[] }) {
  return (
    <span aria-hidden="true" dir="ltr" className="flex shrink-0 gap-1">
      {stories.map((story) => (
        <Cover key={story.story_id} story={story} />
      ))}
    </span>
  );
}

function Cover({ story }: { story: StorySummary }) {
  const [failed, setFailed] = useState(false);
  const shape = 'block h-[30px] w-[22px] rounded-[5px]';
  if (story.cover_image_url && !failed) {
    return <img src={story.cover_image_url} alt="" className={`${shape} object-cover`} onError={() => setFailed(true)} />;
  }
  return <span className={shape} style={{ backgroundImage: generateUniqueGradient(story.story_id) }} />;
}
