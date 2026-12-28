import { Navigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, Loader2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useStoryActions } from '../../hooks/useStoryActions';
import { useHistoryOverlay } from '../../hooks/useHistoryOverlay';
import { useFamilyChildren, useLibraryStories } from '../../api';
import { figureArt } from '../../lib/children';
import { applyView, isViewActive } from '../../lib/libraryView';
import { useLibraryView } from '../../lib/useLibraryView';
import { GENERAL_SHELF, groupShelves } from '../../lib/shelves';
import { useHeadingFocus } from '../Register/hooks/useHeadingFocus';
import NewStoryBanner from '../../components/library/NewStoryBanner';
import LibraryLoadError from '../../components/library/LibraryLoadError';
import LibraryToolbar from '../../components/library/LibraryToolbar';
import SortFilterSheet from '../../components/library/SortFilterSheet';
import StoryGrid from '../../components/library/StoryGrid';

/**
 * Shelf (06, LIB 3.3): one child's saved stories, or the general shelf's, two
 * per row, newest first, with search, sort and filter (2.4) and each card's
 * star and ⋯ (20). A shelf whose child is no longer active opens the library
 * instead.
 */
export default function ShelfPage() {
  const { t } = useTranslation();
  const heading = useHeadingFocus();
  const { shelfId = GENERAL_SHELF } = useParams();
  const { isLoggedIn, userId } = useAuth();
  const library = useLibraryStories(isLoggedIn ? userId : null);
  const family = useFamilyChildren(isLoggedIn);
  const children = family.data?.children ?? [];
  const viewKey = `${userId ?? ''}:shelf:${shelfId}`;
  const [view, setView] = useLibraryView(viewKey);
  // Sort and filter (19) is a history entry, so back closes it (3.4).
  const [filtering, openFilters, closeFilters] = useHistoryOverlay<true>('filters');
  const actions = useStoryActions({ stories: library.data?.stories ?? [], children });

  if (!isLoggedIn) return <Navigate to="/" replace />;

  const isGeneral = shelfId === GENERAL_SHELF;
  const child = isGeneral ? null : children.find((each) => each.child_user_id === shelfId) ?? null;

  // A child's shelf needs the children: wait for them, and leave when the child is gone.
  if (!isGeneral && family.isSuccess && !child) return <Navigate to="/library" replace />;
  if (!isGeneral && family.isError) return <Navigate to="/library" replace />;

  const name = child?.child_nickname ?? '';
  const title = child ? t('library.shelf.childTitle', { name }) : isGeneral ? t('library.shelf.generalTitle') : '';
  const spinner = (
    <div className="flex justify-center py-10">
      <Loader2 aria-label={t('library.loading')} className="h-10 w-10 animate-spin text-tzipur-sky" />
    </div>
  );

  let body;
  let shelfStories = null;
  if (!isGeneral && !child) {
    body = spinner;
  } else if (library.data) {
    const { childShelves, general } = groupShelves(library.data.stories, children);
    const stories = child ? childShelves.find((shelf) => shelf.child?.child_user_id === child.child_user_id)?.stories ?? [] : general.stories;
    shelfStories = stories;
    body = stories.length ? (
      <>
        <LibraryToolbar key={viewKey} view={view} setView={setView} placeholder={t('library.search.shelf')} onFilters={() => openFilters(true)} />
        <StoryGrid
          stories={applyView(stories, view)}
          counted={isViewActive(view)}
          onFavorite={actions.toggleFavorite}
          onActions={actions.openActions}
        />
      </>
    ) : (
      // An empty shelf: nothing to search or filter (3.3).
      <p className="py-6 text-center text-tzipur-muted">{t('library.shelf.empty')}</p>
    );
  } else if (library.isError) {
    body = <LibraryLoadError onRetry={() => void library.refetch()} retrying={library.isFetching} />;
  } else {
    body = spinner;
  }

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      <div className="flex flex-col gap-3 px-5 pt-4 pb-6">
        <div className="flex items-center gap-2">
          {(child || isGeneral) && (
            <span aria-hidden="true" className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-tzipur-sand text-[17px]">
              {child ? figureArt(child.avatar_id) : <BookOpen className="h-4 w-4 text-tzipur-sky" />}
            </span>
          )}
          <h1 ref={heading} tabIndex={-1} className="font-serif text-[1.3rem] font-bold text-tzipur-sky text-start outline-none">
            {title}
          </h1>
        </div>
        <NewStoryBanner
          label={child ? t('library.banner.createFor', { name }) : t('library.banner.create')}
          childId={child?.child_user_id}
        />
        {body}
      </div>
      {filtering && shelfStories && (
        <SortFilterSheet
          stories={shelfStories}
          view={view}
          onApply={(filters) => {
            setView((before) => ({ ...before, ...filters }));
            closeFilters();
          }}
          onClose={closeFilters}
        />
      )}
      {actions.sheets}
    </div>
  );
}
