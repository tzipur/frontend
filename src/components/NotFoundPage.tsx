import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SearchX } from 'lucide-react';

/**
 * The plain not-found page for the whole app (ADM 2.1). The admin pages show
 * it to a parent, so it says nothing about what is behind the address.
 */
export default function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <main
      dir="rtl"
      className="flex min-h-[60dvh] flex-1 flex-col items-center justify-center gap-4 bg-tzipur-cream p-6 text-center text-tzipur-brown"
    >
      <div className="flex h-20 w-20 items-center justify-center rounded-full border border-tzipur-border bg-tzipur-surface text-tzipur-muted">
        <SearchX aria-hidden="true" size={40} />
      </div>
      <h1 className="font-serif text-2xl font-bold text-tzipur-sky">{t('components.notFound.title')}</h1>
      <p className="max-w-[300px] text-base text-tzipur-brown/70">{t('components.notFound.body')}</p>
      <Link
        to="/"
        className="rounded-2xl bg-tzipur-sky px-6 py-3 font-bold text-white shadow-md hover:bg-tzipur-sky-dark"
      >
        {t('components.notFound.home')}
      </Link>
    </main>
  );
}
