/** The two sections of the Terms and privacy page (PROF 3.8), in page order. */
export const LEGAL_SECTIONS = ['terms', 'privacy'] as const;

export type LegalSection = (typeof LEGAL_SECTIONS)[number];

/** The terms version is the publication date, 'YYYY-MM-DD'; shown as DD.MM.YYYY. */
export function formatTermsVersion(version: string) {
  const [year, month, day] = version.split('-');
  return `${day}.${month}.${year}`;
}
