import { WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { errorKey } from '../lib/errors';

/** E-00: shown while the device is offline; the buttons stay disabled until it reconnects. */
export default function OfflineBanner() {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="flex items-center gap-2 rounded-2xl bg-tzipur-error-bg px-4 py-3 text-sm font-bold text-tzipur-error"
    >
      <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{t(errorKey('E00'))}</span>
    </div>
  );
}
