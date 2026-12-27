import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LogOut } from 'lucide-react';
import ConfirmDialog from '../ConfirmDialog';
import { logOutAndReload } from '../../lib/account';
import { useHasUnsavedChanges } from '../../lib/unsavedChanges';

/**
 * Log out (10, PROF 2.4, 3.4). התנתקות spins until the page reloads at '/';
 * it works offline too. With unsaved changes behind it, one more line warns.
 */
export default function LogoutDialog({ onCancel }: { onCancel: () => void }) {
  const { t } = useTranslation();
  const unsaved = useHasUnsavedChanges();
  const [busy, setBusy] = useState(false);
  return (
    <ConfirmDialog
      title={t('menu.logoutDialog.title')}
      body={(
        <>
          {t('menu.logoutDialog.body')}
          {unsaved && <span className="mt-2 block font-bold text-tzipur-brown">{t('common.leave.body')}</span>}
        </>
      )}
      icon={<LogOut className="h-6 w-6" />}
      confirmLabel={t('menu.logout')}
      busy={busy}
      onConfirm={() => {
        setBusy(true);
        void logOutAndReload();
      }}
      onCancel={onCancel}
    />
  );
}
