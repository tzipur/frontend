import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import DynamicText from '../../../components/DynamicText';
import { useSignedImage } from '../../../lib/useSignedImage';
import EndPage from './EndPage';
import type { PageInfo } from '../hooks/useReadingPage';
import type { ReadableStory } from '../../../api/stories';

interface ReadingPanelProps {
  currentPageIndex: number;
  direction: number;
  currentPage: PageInfo | undefined;
  isFirstPage: boolean;
  isLastPage: boolean;
  goNext: () => void;
  goPrev: () => void;
  goFirst: () => void;
  coachingTip?: string;
  storyId?: string;
  /** The story, for the end page's save. */
  story?: ReadableStory;
  /** Fetches the story again for fresh links, after a picture failed once (LIB 2.5). */
  onImageExpired: () => void;
}

const pageVariants = {
  enter: (_dir: number) => ({
    x: 0,
    rotateY: 0,
    z: -100,
    opacity: 0,
    scale: 0.85,
    zIndex: 0,
  }),
  center: {
    x: 0,
    rotateY: 0,
    z: 0,
    opacity: 1,
    scale: 1,
    zIndex: 10,
  },
  exit: (dir: number) => ({
    x: dir > 0 ? '100%' : '-100%',
    rotateY: dir > 0 ? 45 : -45,
    z: 100,
    opacity: 0,
    scale: 1.05,
    zIndex: 20,
  }),
};

export default function ReadingPanel({
  currentPageIndex,
  direction,
  currentPage,
  isFirstPage,
  isLastPage,
  goNext,
  goPrev,
  goFirst,
  coachingTip,
  storyId,
  story,
  onImageExpired,
}: ReadingPanelProps) {
  const { t } = useTranslation();
  return (
    <AnimatePresence mode="popLayout" custom={direction}>
      <motion.main 
        key={currentPageIndex}
        custom={direction}
        variants={pageVariants}
        initial="enter"
        animate="center"
        exit="exit"
        transition={{ type: 'spring', stiffness: 100, damping: 20 }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.3}
        onDragEnd={(_e, { offset, velocity }) => {
          if (offset.x < -30 || velocity.x < -400) setTimeout(goPrev, 50);
          else if (offset.x > 30 || velocity.x > 400) setTimeout(goNext, 50);
        }}
        className="flex-1 min-h-0 overflow-hidden bg-tzipur-cream rounded-t-[36px] mb-2 mx-2 shadow-raised-panel z-20 relative px-2 py-4 flex flex-col justify-between border border-tzipur-border touch-pan-y"
      >
        {/* Navigation + Text Container (For Normal Pages) */}
        {!currentPage?.isEndPage ? (
          <div className="relative flex-1 min-h-0 flex flex-col w-full px-2 overflow-hidden">
            {/* Story Text */}
            <div className="flex-1 w-full flex items-center justify-center text-center px-4 relative z-0 pointer-events-none [perspective:1200px] min-h-0 overflow-hidden">
              {currentPage?.isTitlePage ? (
                <div className="flex flex-col items-center justify-center gap-5 pointer-events-auto max-h-full">
                  <ChapterImage src={currentPage.imageUrl} onExpired={onImageExpired} />
                  <h2 className="font-sans text-4xl sm:text-5xl font-bold text-tzipur-sky leading-[1.8]">
                    {currentPage.text}
                  </h2>
                </div>
              ) : (
                <DynamicText 
                  text={currentPage?.text || ''} 
                  minSize={18}
                  maxSize={26}
                  className="font-sans font-medium text-tzipur-brown/90 leading-[1.8]"
                />
              )}
            </div>

            {/* The page arrows, each with a small הקודם / הבא above it, and the page
                number between them (mockup 34). In RTL the previous page is on the
                right; in English the arrows turn round. The name adds "page" for screen readers. */}
            <div className="relative z-20 shrink-0 flex items-end justify-between px-2 pt-2">
              <PageArrow
                label={t('reading.prev')}
                name={t('reading.prevPage')}
                onClick={goPrev}
                hidden={isFirstPage}
                icon={<ChevronRight size={28} strokeWidth={2} aria-hidden="true" className="ltr:-scale-x-100" />}
              />
              <span className="pb-3 text-tzipur-brown/60 font-sans font-medium text-base">
                {currentPageIndex + 1}
              </span>
              <PageArrow
                label={t('reading.next')}
                name={t('reading.nextPage')}
                onClick={goNext}
                hidden={isLastPage}
                icon={<ChevronLeft size={28} strokeWidth={2} aria-hidden="true" className="ltr:-scale-x-100" />}
              />
            </div>
          </div>
        ) : (
          /* End Page Component */
          <EndPage goPrev={goPrev} goFirst={goFirst} coachingTip={coachingTip} storyId={storyId} story={story} />
        )}
      </motion.main>
    </AnimatePresence>
  );
}

/**
 * A chapter's picture on its title page. It sits inside the page keyed by its index, so each
 * page gets its own retry: a failed link fetches the story again once, and a second failure
 * shows the title alone (LIB 2.5).
 */
function ChapterImage({ src, onExpired }: { src?: string; onExpired: () => void }) {
  const image = useSignedImage(src, onExpired);
  if (!image.src) return null;
  return (
    <img
      src={image.src}
      alt=""
      loading="lazy"
      decoding="async"
      onError={image.onError}
      className="w-auto max-w-[min(72%,18rem)] max-h-[42dvh] aspect-square object-cover rounded-3xl shadow-md border border-tzipur-border"
    />
  );
}

/** One page arrow with its word above it. Hidden but still holding its place on the first or last page, so the other arrow doesn't move. */
function PageArrow({ label, name, onClick, hidden, icon }: {
  label: string; name: string; onClick: () => void; hidden: boolean; icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={hidden}
      aria-label={name}
      className={`flex min-w-11 flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-tzipur-brown/60 transition-colors hover:text-tzipur-brown/80 ${hidden ? 'invisible' : ''}`}
    >
      <span className="font-sans text-xs font-medium">{label}</span>
      {icon}
    </button>
  );
}
