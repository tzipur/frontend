import { useTranslation } from 'react-i18next';
import { Button } from '../Button';

/** LIB E-50, in place of the shelves on 05 and 06, with a retry. */
export default function LibraryLoadError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-tzipur-border bg-tzipur-surface p-5 text-center">
      <p className="text-tzipur-brown">{t('library.errors.E50')}</p>
      <Button type="button" variant="secondary" size="sm" disabled={retrying} aria-busy={retrying} onClick={onRetry}>
        {t('library.retry')}
      </Button>
    </div>
  );
}
