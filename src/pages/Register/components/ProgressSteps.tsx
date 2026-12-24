import { useTranslation } from 'react-i18next';

const REGISTER_STEPS = ['register.progress.email', 'register.progress.code', 'register.progress.password', 'register.progress.children'];

interface Props {
  /** The current step, counted from 1. */
  step: number;
  /** The i18n keys of the segment labels, in order. Registration's four by default. */
  steps?: readonly string[];
  /** The i18n key of the bar's accessible name, given {{n}}. */
  labelKey?: string;
}

/** The labelled bar above each step: Registration's four parts, or Forgot password's three. */
export default function ProgressSteps({ step, steps = REGISTER_STEPS, labelKey = 'register.progress.label' }: Props) {
  const { t } = useTranslation();
  return (
    <ol aria-label={t(labelKey, { n: step })} className="flex w-full gap-2">
      {steps.map((key, i) => {
        const n = i + 1;
        return (
          <li key={key} aria-current={n === step ? 'step' : undefined} className="flex flex-1 flex-col gap-1">
            <span
              aria-hidden="true"
              className={`h-1.5 rounded-full ${n <= step ? 'bg-tzipur-sky' : 'bg-tzipur-border'}`}
            />
            <span className={`text-center text-xs ${n === step ? 'font-bold text-tzipur-brown' : 'text-tzipur-muted'}`}>
              {t(key)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
