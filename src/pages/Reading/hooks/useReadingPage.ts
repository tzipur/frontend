import { useState, useMemo, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { paginateChapterText } from '../../../lib/paginateChapterText';
import { useCountRead, useStory } from '../../../api';
import { emitEvent } from '../../../api/events';
import type { ReadableStory, StoryChapter } from '../../../api/stories';

// The backend sends no chapter titles yet, but a chapter may get one in the
// future; read it if present, otherwise fall back to "פרק מספר N".
type MaybeTitledChapter = StoryChapter & { chapter_name?: string | null; title?: string | null };

export interface PageInfo {
  text: string;
  chapterTitle: string;
  isTitlePage?: boolean;
  isEndPage?: boolean;
  /** The chapter's illustration, shown on its opening (title) page. */
  imageUrl?: string;
}

interface UseReadingPageResult {
  story: ReadableStory | undefined;
  isLoading: boolean;
  pages: PageInfo[];
  currentPageIndex: number;
  direction: number;
  totalPages: number;
  currentPage: PageInfo | undefined;
  isFirstPage: boolean;
  isLastPage: boolean;
  wordsPerPage: number;
  goNext: () => void;
  goPrev: () => void;
  goFirst: () => void;
  /** LIB 2.5: a picture's signed link failed; fetch the story again, which signs again. */
  refreshImages: () => void;
  navigate: ReturnType<typeof useNavigate>;
}

const wordsPerPage: number = 20;

export function useReadingPage(): UseReadingPageResult {
  const { storyId } = useParams<{ storyId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const stateStory = location.state?.story as ReadableStory | undefined;

  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [direction, setDirection] = useState(0); // -1 = going back, 1 = going forward

  // A story handed over by the previous screen is read as is, until one of its
  // pictures fails: then it's fetched, for fresh links (LIB 2.5).
  const [wantFresh, setWantFresh] = useState(false);
  const queryClient = useQueryClient();
  const { data: fetchedStory, isLoading: isFetching } = useStory(
    stateStory && !wantFresh ? null : (storyId || null),
  );
  const story = (wantFresh && fetchedStory) || stateStory || fetchedStory;
  const isLoading = stateStory ? false : isFetching;
  const refreshImages = () => {
    if (stateStory && !wantFresh) setWantFresh(true);
    else void queryClient.invalidateQueries({ queryKey: ['story', storyId] }, { cancelRefetch: false });
  };

  // F-D metrics: a story was opened for reading. Emit once per story id so a
  // re-read (goFirst) or re-render doesn't double-count within a mount.
  const readEmittedFor = useRef<string | null>(null);
  useEffect(() => {
    const id = story?.story_id || storyId;
    if (id && readEmittedFor.current !== id) {
      readEmittedFor.current = id;
      emitEvent('story_read', id);
    }
  }, [story, storyId]);

  // Flatten all chapters into a single array of pages
  const pages: PageInfo[] = useMemo(() => {
    if (!story) return [];
    const result: PageInfo[] = [];
    for (const chapter of (story.chapters || []) as MaybeTitledChapter[]) {
      const chapterTitle = chapter.chapter_name || chapter.title || `פרק מספר ${chapter.chapter_num}`;
      result.push({
        text: chapterTitle,
        chapterTitle: chapterTitle,
        isTitlePage: true,
        imageUrl: chapter.image_url || undefined,
      });

      const pageTexts = paginateChapterText(chapter.text, wordsPerPage);
      for (const text of pageTexts) {
        result.push({
          text,
          chapterTitle: chapterTitle,
        });
      }
    }

    result.push({
      text: '', // Text handled by translation in component
      chapterTitle: 'end',
      isEndPage: true,
    });

    return result;
  }, [story, wordsPerPage]);

  const totalPages = pages.length;
  const currentPage = pages[currentPageIndex];

  // LIB 4.6: reaching the end page counts one read, once per opening. "Read
  // again" (goFirst) starts a new opening. Silent: a failed count is lost.
  const { mutate: countRead } = useCountRead();
  const countedOpening = useRef(false);
  const atEnd = !!currentPage?.isEndPage;
  const readId = story?.story_id;
  useEffect(() => {
    if (atEnd && readId && !countedOpening.current) {
      countedOpening.current = true;
      countRead(readId);
    }
  }, [atEnd, readId, countRead]);
  const isFirstPage = currentPageIndex === 0;
  const isLastPage = currentPageIndex === totalPages - 1;

  // In RTL: dragging left = NEXT, dragging right = PREVIOUS
  const goNext = () => {
    if (!isLastPage) {
      setDirection(1);
      setCurrentPageIndex((prev) => prev + 1);
    }
  };

  const goPrev = () => {
    if (!isFirstPage) {
      setDirection(-1);
      setCurrentPageIndex((prev) => prev - 1);
    }
  };

  // Back to page 1 -- the story as it opens on a first read (the end page's
  // "read again"), so it's a backwards move however far away the reader is.
  const goFirst = () => {
    countedOpening.current = false;
    setDirection(-1);
    setCurrentPageIndex(0);
  };

  return {
    story,
    isLoading,
    pages,
    currentPageIndex,
    direction,
    totalPages,
    currentPage,
    isFirstPage,
    isLastPage,
    wordsPerPage,
    goNext,
    goPrev,
    goFirst,
    refreshImages,
    navigate,
  };
}
