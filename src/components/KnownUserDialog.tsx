import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { UserRound } from 'lucide-react';
import { Button } from './Button';
import Sheet from './Sheet';

interface Props {
  onLogin: () => void;
  onGuest: () => void;
  onClose: () => void;
}

/**
 * "נראה שאנחנו מכירים" (SIGN 3.3, screen 16): before a guest story on a device
 * where a parent signed in before. It never says which account. It opens on its
 * title, and a tap outside, Escape or back closes it.
 */
export default function KnownUserDialog({ onLogin, onGuest, onClose }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const bodyId = useId();
  return (
    <Sheet labelledBy={titleId} describedBy={bodyId} onClose={onClose} variant="center" testId="known-user-dialog">
      <span
        aria-hidden="true"
        className="mx-auto flex h-[52px] w-[52px] items-center justify-center rounded-full bg-tzipur-sky/10 text-tzipur-sky"
      >
        <UserRound className="h-6 w-6" />
      </span>
      <h2
        id={titleId}
        tabIndex={-1}
        data-autofocus
        className="text-center text-[1.3rem] font-bold text-tzipur-brown text-balance outline-none"
      >
        {t('signin.known.title')}
      </h2>
      <p id={bodyId} className="text-center text-sm leading-relaxed text-tzipur-brown">
        {t('signin.known.body')}
      </p>
      <Button type="button" fullWidth onClick={onLogin}>
        {t('signin.known.login')}
      </Button>
      <Button type="button" variant="ghost" fullWidth onClick={onGuest}>
        {t('signin.known.guest')}
      </Button>
    </Sheet>
  );
}
