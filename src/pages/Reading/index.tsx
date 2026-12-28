import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useReadingPage } from './hooks/useReadingPage';
import ReadingHero from './components/ReadingHero';
import ReadingPanel from './components/ReadingPanel';

export default function ReadingPage() {
  const {
    story,
    isLoading,
    currentPageIndex,
    direction,
    currentPage,
    isFirstPage,
    isLastPage,
    goNext,
    goPrev,
    goFirst,
    refreshImages,
  } = useReadingPage();
  const { t } = useTranslation();

  // Opened without a story in hand (a reload, a link): wait for the fetch
  // before saying it wasn't found.
  if (!story && isLoading) {
    return (
      <div role="status" className="flex flex-col items-center justify-center min-h-[100dvh] bg-tzipur-cream">
        <Loader2 aria-hidden="true" className="w-8 h-8 animate-spin text-tzipur-sky" />
        <span className="sr-only">{t('reading.loading')}</span>
      </div>
    );
  }

  if (!story) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[100dvh] p-8 text-center">
        <h1 className="font-serif text-2xl text-tzipur-brown mb-4">
          {t('reading.notFound')}
        </h1>
        <Link
          to="/"
          className="text-tzipur-sky font-medium hover:underline"
        >
          {t('reading.backHome')}
        </Link>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="absolute inset-0 flex flex-col overflow-hidden bg-tzipur-cream [perspective:1000px]"
    >
      <ReadingHero
        title={story.title ?? ''}
        imageUrl={story.cover_image_url ?? undefined}
        seed={story.story_id}
        onImageExpired={refreshImages}
      />
      <ReadingPanel 
        currentPageIndex={currentPageIndex}
        direction={direction}
        currentPage={currentPage}
        isFirstPage={isFirstPage}
        isLastPage={isLastPage}
        goNext={goNext}
        goPrev={goPrev}
        goFirst={goFirst}
        coachingTip={story.coaching_tip ?? undefined}
        storyId={story.story_id}
        story={story}
        onImageExpired={refreshImages}
      />
    </motion.div>
  );
}
