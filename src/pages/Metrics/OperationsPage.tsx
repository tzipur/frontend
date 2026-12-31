import { useTranslation } from 'react-i18next';
import { CleanupCards } from './components/cleanup';
import { MetricsBoard, type BoardSection } from './components/MetricsBoard';

/**
 * The operations metrics (screen 41b), inside the admin pages like 41: how
 * the system runs, not what parents do. For now the nightly jobs that delete
 * data, with what each found and deleted (users, stories, images) and the time
 * it took.
 */
export default function OperationsPage() {
  const { t } = useTranslation();
  const sections: BoardSection[] = [
    {
      topic: 'cleanup',
      title: t('metrics.cleanup.title'),
      render: ({ cleanup }) => cleanup && <CleanupCards cleanup={cleanup} />,
    },
  ];
  return <MetricsBoard title={t('metrics.operations.title')} sections={sections} />;
}
