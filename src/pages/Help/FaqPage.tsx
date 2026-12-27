import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import Page from '../../components/Page';
import { linkClass } from '../Register/components/styles';

const QUESTIONS = ['illustrations', 'leaving', 'safe', 'childData', 'noCode'] as const;
type Question = (typeof QUESTIONS)[number];

/** Questions and answers (13b, PROF 3.6). The first two start open. Open to anyone, starts no session. */
export default function FaqPage() {
  const { t } = useTranslation();
  const [open, setOpen] = useState<ReadonlySet<Question>>(() => new Set(QUESTIONS.slice(0, 2)));

  const toggle = (question: Question) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(question)) next.add(question);
      return next;
    });

  return (
    <Page title={t('faq.title')}>
      <ul className="flex flex-col gap-3">
        {QUESTIONS.map((question) => {
          const expanded = open.has(question);
          return (
            <li key={question} className="rounded-3xl border border-tzipur-border bg-tzipur-surface">
              <h2>
                <button
                  type="button"
                  id={`faq-q-${question}`}
                  aria-expanded={expanded}
                  aria-controls={`faq-a-${question}`}
                  onClick={() => toggle(question)}
                  className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start font-bold text-tzipur-brown"
                >
                  <span className="min-w-0 flex-1">{t(`faq.items.${question}.q`)}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-5 w-5 shrink-0 text-tzipur-muted transition-transform ${expanded ? 'rotate-180' : ''}`}
                  />
                </button>
              </h2>
              <div
                id={`faq-a-${question}`}
                role="region"
                aria-labelledby={`faq-q-${question}`}
                hidden={!expanded}
                className="px-4 pb-4 text-sm leading-relaxed text-tzipur-brown/80"
              >
                {t(`faq.items.${question}.a`)}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-auto pt-6 text-center text-sm text-tzipur-muted">
        {t('faq.notFound')}{' '}
        <Link to="/contact" className={linkClass}>{t('faq.contact')}</Link>
      </p>
    </Page>
  );
}
