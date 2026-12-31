import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Languages, Lock, LogOut, Mail, Trash2, User, Users } from 'lucide-react';
import { useFamilyChildren } from '../../api';
import { ListCard, ListRow } from '../../components/ListCard';
import LanguagePicker from '../../components/LanguagePicker';
import Page from '../../components/Page';
import { useAuth } from '../../hooks/useAuth';
import { useOpenLogout } from '../../layouts/shell';
import { figureArt } from '../../lib/children';
import { isAdminSession } from '../../lib/admin';

const icon = (Glyph: typeof User) => <Glyph className="h-5 w-5" strokeWidth={1.8} />;

/**
 * My account (08, PROF 3.3): who is signed in, the children (KIDS 14), the
 * account's email and password (ACC 11, 12), log out (10), the language, and
 * deleting the account (13a) apart at the bottom.
 */
export default function AccountPage() {
  const { t } = useTranslation();
  const { isLoggedIn, session } = useAuth();
  const openLogout = useOpenLogout();
  const family = useFamilyChildren(isLoggedIn);

  if (!isLoggedIn) return <Navigate to="/" replace />;

  const email = session?.user.email;
  const children = family.data?.children;
  const figures = [...(children ?? [])].sort((a, b) => a.birth_year - b.birth_year).slice(0, 3);

  return (
    <Page title={t('account.title')}>
      <div className="flex items-center gap-3 px-1">
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-tzipur-sand text-tzipur-brown">
          <User className="h-6 w-6" strokeWidth={1.8} />
        </span>
        <p className="flex min-w-0 flex-col">
          <span className="text-sm text-tzipur-muted">{t('menu.signedInAs')}</span>
          <bdi dir="ltr" className="truncate text-start font-bold text-tzipur-brown">{email}</bdi>
        </p>
      </div>

      <ListCard>
        <ListRow
          icon={icon(Users)}
          label={t('account.children')}
          to="/children"
          extra={
            children && children.length === 0 ? (
              <span className="shrink-0 text-sm text-tzipur-muted">{t('account.noChildren')}</span>
            ) : (
              <span aria-hidden="true" className="flex shrink-0 -space-x-2 rtl:space-x-reverse">
                {figures.map((child) => (
                  <span
                    key={child.child_user_id}
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-tzipur-surface bg-tzipur-sand text-lg"
                  >
                    {figureArt(child.avatar_id)}
                  </span>
                ))}
              </span>
            )
          }
        />
      </ListCard>

      <h2 className="px-1 text-xs font-bold text-tzipur-muted">{t('account.details')}</h2>
      <ListCard>
        <ListRow icon={icon(Mail)} label={t('account.changeEmail')} to="/account/email" />
        <ListRow icon={icon(Lock)} label={t('account.changePassword')} to="/account/password" />
        <ListRow icon={icon(LogOut)} label={t('menu.logout')} onClick={openLogout} />
      </ListCard>

      <h2 className="px-1 text-xs font-bold text-tzipur-muted">{t('account.preferences')}</h2>
      <ListCard>
        <li className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-tzipur-brown">
          <span aria-hidden="true" className="text-tzipur-sky">{icon(Languages)}</span>
          <span id="account-language" className="min-w-0 flex-1 truncate">{t('language.label')}</span>
          <LanguagePicker labelledBy="account-language" />
        </li>
      </ListCard>

      {/* A staff account's family stays with the staff account, which is removed by hand (ADM 2.9). */}
      {!isAdminSession(session) && (
        <ListCard className="mt-auto">
          <ListRow icon={icon(Trash2)} label={t('account.delete')} to="/account/delete" danger />
        </ListCard>
      )}
    </Page>
  );
}
