import { useTranslation } from 'react-i18next';
import type { Blocker } from 'react-router-dom';
import ConfirmDialog from './ConfirmDialog';

/** The standard leave dialog (KIDS 3.1.1), shown while a leave guard holds a navigation. */
export default function LeaveDialog({ blocker }: { blocker: Blocker }) {
  const { t } = useTranslation();
  if (blocker.state !== 'blocked') return null;
  return (
    <ConfirmDialog
      title={t('common.leave.title')}
      body={t('common.leave.body')}
      confirmLabel={t('common.leave.confirm')}
      cancelLabel={t('common.leave.stay')}
      onConfirm={() => blocker.proceed()}
      onCancel={() => blocker.reset()}
    />
  );
}
