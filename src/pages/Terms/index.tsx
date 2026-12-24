import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import TermsContent from '../../components/Legal/TermsContent';
import { headingClass } from '../Register/components/styles';

/** Terms and privacy (PROF 3.8): /terms and /privacy open the same page at their section. Public; starts no session. */
export default function TermsPage() {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  return (
    <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar">
      <div className="mx-auto flex w-full max-w-sm flex-col gap-6 px-4 py-6 sm:px-6">
        <h1 className={headingClass}>{t('legal.title')}</h1>
        <TermsContent section={pathname === '/privacy' ? 'privacy' : 'terms'} headingLevel="h2" />
      </div>
    </main>
  );
}
