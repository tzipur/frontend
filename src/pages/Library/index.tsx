import { Link, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, Loader2, Plus } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useFamilyChildren, useLibraryStories } from '../../api';
import { useSaveFlow } from '../../hooks/useSaveFlow';
import { useStoryActions } from '../../hooks/useStoryActions';
import { useHistoryOverlay } from '../../hooks/useHistoryOverlay';
import { figureArt } from '../../lib/children';
import { applyView, isViewActive } from '../../lib/libraryView';
import { useLibraryView } from '../../lib/useLibraryView';
import { GENERAL_SHELF, groupShelves, shelfChildOf } from '../../lib/shelves';
import { useHeadingFocus } from '../Register/hooks/useHeadingFocus';
import NewStoryBanner from '../../components/library/NewStoryBanner';
import LibraryLoadError from '../../components/library/LibraryLoadError';
import ReadyCard from '../../components/library/ReadyCard';
import ShelfRow from '../../components/library/ShelfRow';
import LibraryToolbar from '../../components/library/LibraryToolbar';
import SortFilterSheet from '../../components/library/SortFilterSheet';
import StoryGrid from '../../components/library/StoryGrid';

/**
 * Library (05, LIB 3.2): the parent's ready-to-read stories, then the shelves,
 * one per active child and the general one. Registered parents only, as 18.
 * A search, a filter or a sort other than the default swaps both for one grid
 * of the saved stories that match, each naming its shelf (2.4).
 */
export default function LibraryPage() {
  const { t } = useTranslation();
  const heading = useHeadingFocus();
  const { isLoggedIn, userId } = useAuth();
  const library = useLibraryStories(isLoggedIn ? userId : null);
  const family = useFamilyChildren(isLoggedIn);
  const saveFlow = useSaveFlow();
  const children = family.data?.children ?? [];
  const list = library.data;
  const viewKey = `${userId ?? ''}:library`;
  const [view, setView] = useLibraryView(viewKey);
  // Sort and filter (19) is a history entry, so back closes it (3.4).
  const [filtering, openFilters, closeFilters] = useHistoryOverlay<true>('filters');
  const actions = useStoryActions({ stories: list?.stories ?? [], children });

  if (!isLoggedIn) return <Navigate to="/" replace />;

  // Nothing saved and nothing ready: nothing to search (3.2).
  const searchable = !!list && (list.stories.length > 0 || list.ready.length > 0);
  let body;
  if (list && searchable && isViewActive(view)) {
    body = (
      <StoryGrid
        stories={applyView(list.stories, view)}
        counted
        shelfName={actions.shelfName}
        onFavorite={actions.toggleFavorite}
        onActions={actions.openActions}
      />
    );
  } else if (list) {
    const { stories, ready } = list;
    const { childShelves, general } = groupShelves(stories, children);
    body = (
      <>
        {ready.length > 0 && (
          <section aria-labelledby="ready-title" className="flex flex-col gap-2">
            <h2 id="ready-title" className="text-sm font-bold text-tzipur-muted text-start">{t('library.ready.title')}</h2>
            <ul className="flex flex-col gap-2">
              {ready.map((story) => (
                <ReadyCard
                  key={story.story_id}
                  story={story}
                  childName={shelfChildOf(story.created_for, children)?.child_nickname}
                  saving={saveFlow.isSaving}
                  onSave={() => void saveFlow.start(story)}
                />
              ))}
            </ul>
          </section>
        )}
        <section aria-labelledby="shelves-title" className="flex flex-col gap-2">
          <h2 id="shelves-title" className="text-sm font-bold text-tzipur-muted text-start">{t('library.shelves.title')}</h2>
          {/* Each child has a shelf from the moment the child is added, even before any story (3.2). */}
          {stories.length === 0 && ready.length === 0 && (
            <p className="py-2 text-center text-tzipur-muted">{t('library.emptyAll')}</p>
          )}
          <ul className="flex flex-col gap-2">
            {childShelves.map(({ child, stories: shelf }) => (
              <ShelfRow
                key={child!.child_user_id}
                to={`/library/shelf/${child!.child_user_id}`}
                icon={figureArt(child!.avatar_id)}
                title={t('library.shelf.childTitle', { name: child!.child_nickname ?? '' })}
                line={t('library.shelf.count', { count: shelf.length })}
                stories={shelf}
              />
            ))}
            {family.isSuccess && children.length === 0 && (
              <li>
                <Link
                  to="/children?new=1"
                  className="flex min-h-16 items-center gap-3 rounded-2xl border border-dashed border-tzipur-border p-3 text-tzipur-sky focus-visible:outline-2 focus-visible:outline-tzipur-sky"
                >
                  <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-tzipur-sky/10">
                    <Plus size={20} />
                  </span>
                  <span className="font-bold">{t('library.addChild')}</span>
                </Link>
              </li>
            )}
            <ShelfRow
              to={`/library/shelf/${GENERAL_SHELF}`}
              icon={<BookOpen className="h-5 w-5 text-tzipur-sky" />}
              title={t('library.shelf.generalTitle')}
              line={t('library.shelf.generalCount', { count: general.stories.length })}
              stories={general.stories}
            />
          </ul>
        </section>
      </>
    );
  } else if (library.isError) {
    body = <LibraryLoadError onRetry={() => void library.refetch()} retrying={library.isFetching} />;
  } else {
    body = (
      <div className="flex justify-center py-10">
        <Loader2 aria-label={t('library.loading')} className="h-10 w-10 animate-spin text-tzipur-sky" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      <div className="flex flex-col gap-3 px-5 pt-4 pb-6">
        <h1 ref={heading} tabIndex={-1} className="text-[1.3rem] font-bold text-tzipur-brown text-start outline-none">
          {t('library.title')}
        </h1>
        <NewStoryBanner label={t('library.banner.create')} />
        {searchable && (
          <LibraryToolbar key={viewKey} view={view} setView={setView} placeholder={t('library.search.library')} onFilters={() => openFilters(true)} />
        )}
        {body}
      </div>
      {filtering && list && (
        <SortFilterSheet
          stories={list.stories}
          view={view}
          onApply={(filters) => {
            setView((before) => ({ ...before, ...filters }));
            closeFilters();
          }}
          onClose={closeFilters}
        />
      )}
      {saveFlow.picker}
      {actions.sheets}
    </div>
  );
}
