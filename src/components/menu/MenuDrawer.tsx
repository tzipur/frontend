import { useEffect, useRef, type KeyboardEvent, type ReactNode, type TouchEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Accessibility, BookOpen, CircleHelp, Download, FileText, House, Languages, Lightbulb, LogOut, MessageSquare, Moon, Plus, ShieldCheck,
  Sun,
  User, X,
} from 'lucide-react';
import { tabbables, trapTab } from '../../lib/focusTrap';
import { useDarkMode } from '../../hooks/useDarkMode';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import LanguagePicker from '../LanguagePicker';

/** Where a menu item goes. `guestCreate` is the guest link of Landing (PROF 2.2). */
export type MenuTarget = string | 'guestCreate' | 'logout';

interface Props {
  /** Registered (24) or the guest menu (09), by PROF 2.1. */
  registered: boolean;
  /** The session's email, in the registered menu's header. */
  email: string | null;
  /** A staff account in the web build: the admin pages come first (ADM 2.1). */
  admin?: boolean;
  onClose: () => void;
  onChoose: (target: MenuTarget) => void;
}

interface Item {
  target: MenuTarget;
  label: string;
  icon: ReactNode;
}

/** A swipe this far toward the drawer's edge closes it. */
const SWIPE_CLOSE_PX = 60;

const icon = (Glyph: typeof House) => <Glyph aria-hidden="true" className="h-5 w-5 shrink-0 text-tzipur-sky" strokeWidth={1.8} />;

/**
 * The side menu (PROF 3.1, 3.2): a modal drawer from the end side, which is
 * the menu button's side. ✕, a tap outside, Escape, a swipe toward the edge or
 * the Android back button closes it (the opener pushed a history entry).
 */
export default function MenuDrawer({ registered, email, admin = false, onClose, onChoose }: Props) {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const { isDark, toggle } = useDarkMode();
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  const panel = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<number | null>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const root = panel.current;
    if (root) (root.querySelector<HTMLElement>('[data-first-item]') ?? tabbables(root)[0] ?? root).focus();
    return () => opener?.focus?.();
  }, []);

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    trapTab(event, panel.current);
  };

  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (start === null) return;
    const moved = event.changedTouches[0].clientX - start;
    // The drawer sits on the end side: the left in Hebrew, the right in English.
    const towardEdge = i18n.dir() === 'rtl' ? -moved : moved;
    if (towardEdge > SWIPE_CLOSE_PX) onClose();
  };

  const help: Item[] = [
    { target: '/tips', label: t('menu.tips'), icon: icon(Lightbulb) },
    { target: '/faq', label: t('menu.faq'), icon: icon(CircleHelp) },
    { target: '/contact', label: t('menu.contact'), icon: icon(MessageSquare) },
    { target: '/terms', label: t('menu.terms'), icon: icon(FileText) },
    { target: '/accessibility', label: t('menu.accessibility'), icon: icon(Accessibility) },
  ];
  const main: Item[] = registered
    ? [
        { target: '/', label: t('menu.home'), icon: icon(House) },
        { target: '/library', label: t('menu.library'), icon: icon(BookOpen) },
        { target: '/create', label: t('menu.create'), icon: icon(Plus) },
      ]
    : [{ target: 'guestCreate', label: t('menu.create'), icon: icon(Plus) }];
  const current = (target: MenuTarget) =>
    target === pathname
    || (target === 'guestCreate' && pathname === '/create')
    || (target === '/terms' && pathname === '/privacy');

  /** `opens` marks the list whose first item gets focus when the menu opens. */
  const list = (items: Item[], opens = false) => (
    <ul className="overflow-hidden rounded-2xl border border-tzipur-border bg-tzipur-surface">
      {items.map((item, index) => {
        const isCurrent = current(item.target);
        return (
          <li key={item.target} className="border-b border-tzipur-border last:border-b-0">
            <button
              type="button"
              data-first-item={(opens && index === 0) || undefined}
              aria-current={isCurrent ? 'page' : undefined}
              onClick={() => (isCurrent ? onClose() : onChoose(item.target))}
              className={`flex min-h-12 w-full items-center gap-3 px-3 text-start text-[0.95rem] text-tzipur-brown ${
                isCurrent ? 'bg-tzipur-sky/10 font-bold' : 'hover:bg-tzipur-sky/5'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
  const group = (label: string) => (
    <h2 className="mx-2 -mb-1 text-xs font-bold text-tzipur-muted">{label}</h2>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex bg-black/40"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={t('menu.label')}
        tabIndex={-1}
        onKeyDown={onKey}
        onTouchStart={(event) => {
          swipeStart.current = event.touches[0].clientX;
        }}
        onTouchEnd={onTouchEnd}
        data-testid="menu-drawer"
        className="ms-auto flex h-full w-[84%] max-w-xs flex-col gap-3 overflow-y-auto rounded-s-3xl bg-tzipur-cream px-3 pb-4 pt-5 shadow-2xl outline-none"
      >
        <div className="flex items-start justify-between gap-2">
          {registered && email ? (
            <p className="min-w-0 px-2 pt-1 text-xs text-tzipur-muted">
              {t('menu.signedInAs')}
              <bdi dir="ltr" className="block truncate text-start text-sm font-bold text-tzipur-brown">{email}</bdi>
            </p>
          ) : <span />}
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-tzipur-muted hover:bg-tzipur-sky/10"
            aria-label={t('menu.close')}
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {!registered && (
          <section aria-labelledby="menu-guest-title" className="rounded-2xl border border-tzipur-sky/30 bg-tzipur-sky/5 p-4 text-start">
            <h2 id="menu-guest-title" className="font-bold text-tzipur-brown">{t('menu.guest.title')}</h2>
            <p className="mt-1 text-sm text-tzipur-muted">{t('menu.guest.body')}</p>
            <button
              type="button"
              data-first-item
              onClick={() => (pathname === '/register' ? onClose() : onChoose('/register'))}
              className="mt-3 min-h-12 w-full rounded-2xl bg-tzipur-sky font-bold text-white shadow-md hover:bg-tzipur-sky-dark"
            >
              {t('menu.guest.register')}
            </button>
            <p className="mt-2 text-center text-sm text-tzipur-muted">
              {t('menu.guest.haveAccount')}{' '}
              <button
                type="button"
                onClick={() => (pathname === '/login' ? onClose() : onChoose('/login'))}
                className="min-h-12 font-bold text-tzipur-sky underline"
              >
                {t('menu.guest.login')}
              </button>
            </p>
          </section>
        )}

        <nav aria-label={t('menu.label')} className="flex flex-col gap-3">
          {admin && list([{ target: '/admin', label: t('menu.admin'), icon: icon(ShieldCheck) }])}
          {list(main, registered)}
          {registered && group(t('menu.account'))}
          {registered && list([{ target: '/account', label: t('menu.myAccount'), icon: icon(User) }])}
          {group(t('menu.help'))}
          {list(help)}
          {registered && list([{ target: 'logout', label: t('menu.logout'), icon: icon(LogOut) }])}
        </nav>

        <div className="mt-auto flex flex-col gap-1 pt-2">
          {/* The language (PROF 3.3), kept on the device; a guest has none to choose yet. */}
          {registered && (
            <div className="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-start text-sm text-tzipur-brown">
              {icon(Languages)}
              <span id="menu-language" className="min-w-0 flex-1 truncate">{t('language.label')}</span>
              <LanguagePicker labelledBy="menu-language" />
            </div>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            onClick={toggle}
            className="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-start text-sm text-tzipur-brown hover:bg-tzipur-sky/5"
          >
            {isDark ? icon(Sun) : icon(Moon)}
            <span>{t('menu.darkMode')}</span>
          </button>
          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-start text-sm text-tzipur-brown hover:bg-tzipur-sky/5"
            >
              {icon(Download)}
              <span>{t('menu.install')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
