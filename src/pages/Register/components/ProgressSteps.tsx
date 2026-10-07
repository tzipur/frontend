import { useTranslation } from 'react-i18next';
import type { Step } from '../hooks/useRegistration';

const STEPS = ['email', 'code', 'password', 'children'] as const;

/** The four-part bar above each step. */
export default function ProgressSteps({ step }: { step: Step }) {
  const { t } = useTranslation();
  return (
    <ol aria-label={t('register.progress.label', { n: step })} className="flex w-full gap-2">
      {STEPS.map((name, i) => {
        const n = i + 1;
        return (
          <li key={name} aria-current={n === step ? 'step' : undefined} className="flex flex-1 flex-col gap-1">
            <span
              aria-hidden="true"
              className={`h-1.5 rounded-full ${n <= step ? 'bg-tzipur-sky' : 'bg-tzipur-border'}`}
            />
            <span className={`text-center text-xs ${n === step ? 'font-bold text-tzipur-brown' : 'text-tzipur-muted'}`}>
              {t(`register.progress.${name}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
