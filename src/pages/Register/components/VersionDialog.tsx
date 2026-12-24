import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/Button';
import { errorKey } from '../lib/errors';

/** E-06: the terms changed since this version of the app was loaded; only a reload fixes it. */
export default function VersionDialog() {
  const { t } = useTranslation();
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    button.current?.focus();
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="reg-version-text"
        className="flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-tzipur-surface p-6 shadow-xl"
      >
        <p id="reg-version-text" className="text-center font-bold text-tzipur-brown">
          {t(errorKey('E06'))}
        </p>
        <Button ref={button} type="button" fullWidth onClick={() => window.location.reload()}>
          {t('register.refresh')}
        </Button>
      </div>
    </div>
  );
}
