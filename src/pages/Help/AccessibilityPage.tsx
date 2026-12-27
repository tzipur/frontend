import { useTranslation } from 'react-i18next';
import Page from '../../components/Page';

/** The accessibility statement (PROF 3.8): a placeholder until the statement is written. Open to anyone. */
export default function AccessibilityPage() {
  const { t } = useTranslation();
  return (
    <Page title={t('accessibility.title')}>
      <p className="text-sm leading-relaxed text-tzipur-brown">{t('accessibility.placeholder')}</p>
    </Page>
  );
}
