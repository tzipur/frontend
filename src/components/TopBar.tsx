import type { RefObject } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ChevronRight, ChevronLeft, Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { historyIndex, type BarTitle } from '../layouts/shell';

interface Props {
  /** The page's title (PageTitle); none on pages that show their own heading. */
  title: BarTitle | null;
  /** The main page (18): the app name in place of the back arrow. */
  isMain: boolean;
  /** Landing (01): the menu only. */
  isLanding: boolean;
  menuOpen: boolean;
  onOpenMenu: () => void;
  menuButton: RefObject<HTMLButtonElement | null>;
}

const iconButton =
  'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-tzipur-brown transition-colors hover:bg-tzipur-sky/10';

/**
 * The top bar of every screen but the slides (PROF 2.3): back on the start
 * side, the title, and the menu button on the end side. The main page shows
 * the app name in place of back, as a header strip (LIB 18).
 */
export default function TopBar({ title, isMain, isLanding, menuOpen, onOpenMenu, menuButton }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const showBack = !isMain && !isLanding && location.pathname !== '/';
  // A page opened from a link has nothing behind it in the app: back goes home.
  const goBack = () => (historyIndex() > 0 ? navigate(-1) : navigate('/', { replace: true }));

  return (
    <header
      className={`relative z-40 flex h-14 w-full shrink-0 items-center justify-between px-2 text-tzipur-brown sm:h-16 ${
        isMain ? 'border-b border-tzipur-border bg-tzipur-surface ps-5' : 'bg-tzipur-cream'
      }`}
    >
      <div className="z-10 flex min-w-12 items-center">
        {isMain && (
          <span className="font-serif text-[1.6rem] font-bold text-tzipur-sky">{t('components.topBar.appName')}</span>
        )}
        {showBack && (
          <button type="button" onClick={goBack} className={iconButton} aria-label={t('components.topBar.back')}>
            <ChevronRight aria-hidden="true" className="hidden h-6 w-6 rtl:block" />
            <ChevronLeft aria-hidden="true" className="hidden h-6 w-6 ltr:block" />
          </button>
        )}
      </div>

      {title && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-16 flex items-center justify-center">
          <span className="truncate text-[1.05rem] font-bold">{title.text}</span>
          {title.count && <span className="ms-1.5 shrink-0 text-sm text-tzipur-muted">{title.count}</span>}
        </div>
      )}

      <button
        ref={menuButton}
        type="button"
        onClick={onOpenMenu}
        className={`z-10 ${iconButton}`}
        aria-label={t('components.topBar.menu')}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
      >
        <Menu aria-hidden="true" className="h-6 w-6" />
      </button>
    </header>
  );
}
