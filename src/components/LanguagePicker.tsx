import { useTranslation } from 'react-i18next';
import { LANGUAGE_NAMES, LANGUAGES, isLanguage, setLanguage, DEFAULT_LANGUAGE } from '../lib/language';

interface Props {
  /** The id of the text that names the choice; without it the group says "Language". */
  labelledBy?: string;
  /** Smaller, for the admin pages' side bar. */
  compact?: boolean;
}

/**
 * The language choice (PROF 3.3): one button per language, each named in its
 * own language, the current one pressed. Choosing one shows the app in it
 * at once and keeps it on the device.
 */
export default function LanguagePicker({ labelledBy, compact = false }: Props) {
  const { t, i18n } = useTranslation();
  const current = isLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : DEFAULT_LANGUAGE;
  // The global 48px touch height (index.css, outside Tailwind's layers, so `!`)
  // suits a phone; the admin pages are desktop.
  const size = compact ? 'min-h-0! px-2.5 py-1 text-xs' : 'px-3 text-sm';
  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : t('language.label')}
      className="flex shrink-0 rounded-full border border-tzipur-border bg-tzipur-cream p-0.5"
    >
      {LANGUAGES.map((language) => {
        const pressed = language === current;
        return (
          <button
            key={language}
            type="button"
            lang={language}
            aria-pressed={pressed}
            onClick={() => {
              if (!pressed) setLanguage(language);
            }}
            className={`rounded-full font-bold transition-colors ${size} ${
              pressed ? 'bg-tzipur-sky text-white' : 'text-tzipur-brown hover:bg-tzipur-sand'
            }`}
          >
            {LANGUAGE_NAMES[language]}
          </button>
        );
      })}
    </div>
  );
}
