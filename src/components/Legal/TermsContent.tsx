import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { TERMS_VERSION } from '../../api/registration';
import { formatTermsVersion, LEGAL_SECTIONS, type LegalSection } from '../../lib/legal';

interface Props {
  /** The section to scroll to and focus when it opens. */
  section: LegalSection;
  /** h2 on the page, under its h1; h3 in the sheet, under its title. */
  headingLevel: 'h2' | 'h3';
}

/**
 * The Terms and privacy text (PROF 3.8), shared by /terms, /privacy and registration step 1's sheet (REG 3.1.1).
 * Until the legal text is written (PROF-TBD5), each section says it is coming.
 */
export default function TermsContent({ section, headingLevel: Heading }: Props) {
  const { t } = useTranslation();
  const idPrefix = useId();
  const headings = useRef<Record<LegalSection, HTMLHeadingElement | null>>({ terms: null, privacy: null });
  const version = t('legal.version', { date: formatTermsVersion(TERMS_VERSION) });

  useEffect(() => {
    const heading = headings.current[section];
    heading?.scrollIntoView({ block: 'start' });
    heading?.focus({ preventScroll: true });
  }, [section]);

  return (
    <div className="flex flex-col gap-8">
      {LEGAL_SECTIONS.map((id) => (
        <section key={id} aria-labelledby={`${idPrefix}-${id}`} className="flex flex-col gap-2">
          <Heading
            ref={(element: HTMLHeadingElement | null) => {
              headings.current[id] = element;
            }}
            id={`${idPrefix}-${id}`}
            tabIndex={-1}
            className="scroll-mt-4 text-lg font-bold text-tzipur-brown focus:outline-none"
          >
            {t(`legal.${id}.title`)}
          </Heading>
          <p className="text-sm text-tzipur-brown/70">{version}</p>
          <p className="text-base leading-relaxed text-tzipur-brown">{t(`legal.${id}.placeholder`)}</p>
        </section>
      ))}
    </div>
  );
}
