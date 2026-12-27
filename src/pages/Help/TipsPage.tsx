import { useTranslation } from 'react-i18next';
import { Lightbulb } from 'lucide-react';
import Page from '../../components/Page';

const TIPS = ['what', 'short', 'forWhom', 'edit', 'read'] as const;

/** Tips for a good story (25, PROF 3.5). Static text; open to anyone, starts no session. */
export default function TipsPage() {
  const { t } = useTranslation();
  return (
    <Page title={t('tips.title')}>
      <ul className="flex flex-col gap-3">
        {TIPS.map((tip) => (
          <li key={tip} className="flex items-start gap-3 rounded-3xl border border-tzipur-border bg-tzipur-surface p-4">
            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-tzipur-brown">{t(`tips.items.${tip}.title`)}</h2>
              <p className="mt-1 text-sm leading-relaxed text-tzipur-brown/80">{t(`tips.items.${tip}.text`)}</p>
            </div>
            <Lightbulb aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-tzipur-sky" strokeWidth={1.8} />
          </li>
        ))}
      </ul>
    </Page>
  );
}
