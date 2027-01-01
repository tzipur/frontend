import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import MenuDrawer from './MenuDrawer';
import LogoutDialog from './LogoutDialog';
import TopBar from '../TopBar';
import { renderPage, t } from '../../test/renderPage';
import { useLeaveGuard } from '../../lib/unsavedChanges';

const mocks = vi.hoisted(() => ({ logOutAndReload: vi.fn() }));
vi.mock('../../lib/account', () => mocks);
vi.mock('../../hooks/usePWAInstall', () => ({
  usePWAInstall: () => ({ isInstallable: false, isInstalled: false, promptInstall: vi.fn() }),
}));

const item = (name: string) => screen.getByRole('button', { name });

describe('MenuDrawer (24, 09)', () => {
  const onClose = vi.fn();
  const onChoose = vi.fn();
  beforeEach(() => {
    onClose.mockReset();
    onChoose.mockReset();
  });
  const open = (registered: boolean, url = '/library') =>
    renderPage(
      <MenuDrawer registered={registered} email={registered ? 'parent@example.com' : null} onClose={onClose} onChoose={onChoose} />,
      { path: url },
    );

  it('shows a parent the address, the account and logout, and focuses home', () => {
    open(true);
    expect(screen.getByRole('dialog', { name: t('menu.label') })).toHaveTextContent('parent@example.com');
    expect(item(t('menu.home'))).toHaveFocus();
    fireEvent.click(item(t('menu.myAccount')));
    expect(onChoose).toHaveBeenCalledWith('/account');
    fireEvent.click(item(t('menu.logout')));
    expect(onChoose).toHaveBeenCalledWith('logout');
    expect(screen.queryByText(t('menu.guest.title'))).not.toBeInTheDocument();
  });

  it('lets a parent choose the language, and a guest not yet (PROF 3.3)', () => {
    open(true);
    const picker = screen.getByRole('group', { name: t('language.label') });
    expect(screen.getByRole('button', { name: 'עברית' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
    expect(onChoose).not.toHaveBeenCalled();
    expect(picker).toBeInTheDocument();
  });

  it('has no language choice in the guest menu', () => {
    open(false);
    expect(screen.queryByRole('group', { name: t('language.label') })).not.toBeInTheDocument();
  });

  it('shows a guest the register card, and no account or logout', () => {
    open(false, '/create');
    expect(item(t('menu.guest.register'))).toHaveFocus();
    expect(screen.queryByRole('button', { name: t('menu.myAccount') })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('menu.logout') })).not.toBeInTheDocument();
    expect(item(t('menu.create'))).toHaveAttribute('aria-current', 'page');
    fireEvent.click(item(t('menu.guest.login')));
    expect(onChoose).toHaveBeenCalledWith('/login');
  });

  it('closes on the current page, on ✕, on Escape and on a tap outside', () => {
    open(true);
    fireEvent.click(item(t('menu.library')));
    fireEvent.click(item(t('menu.close')));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByTestId('menu-drawer').parentElement!);
    expect(onClose).toHaveBeenCalledTimes(4);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('marks the legal pages current on the privacy page too', () => {
    open(true, '/privacy');
    expect(item(t('menu.terms'))).toHaveAttribute('aria-current', 'page');
  });

  it('puts the admin pages first for a staff account, and nowhere else (ADM 2.1)', () => {
    const { unmount } = open(false, '/');
    expect(screen.queryByRole('button', { name: t('menu.admin') })).not.toBeInTheDocument();
    unmount();
    renderPage(<MenuDrawer registered={false} email={null} admin onClose={onClose} onChoose={onChoose} />, { path: '/' });
    const buttons = screen.getByRole('navigation').querySelectorAll('button');
    expect(buttons[0]).toHaveAccessibleName(t('menu.admin'));
    fireEvent.click(item(t('menu.admin')));
    expect(onChoose).toHaveBeenCalledWith('/admin');
  });
});

describe('LogoutDialog (10)', () => {
  beforeEach(() => mocks.logOutAndReload.mockReset().mockResolvedValue(undefined));

  function Dirty() {
    useLeaveGuard(true);
    return <LogoutDialog onCancel={vi.fn()} />;
  }

  it('logs out and spins', () => {
    renderPage(<LogoutDialog onCancel={vi.fn()} />);
    expect(screen.queryByText(t('common.leave.body'))).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('menu.logout') }));
    expect(mocks.logOutAndReload).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: t('menu.logout') })).toBeDisabled();
    expect(screen.getByRole('button', { name: t('common.cancel') })).toBeDisabled();
  });

  it('warns about unsaved changes behind it', () => {
    renderPage(<Dirty />, { dataRouter: true });
    expect(screen.getByText(t('common.leave.body'))).toBeInTheDocument();
  });

  it('cancels', () => {
    const onCancel = vi.fn();
    renderPage(<LogoutDialog onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: t('common.cancel') }));
    expect(onCancel).toHaveBeenCalledOnce();
  });
});

describe('TopBar', () => {
  const bar = (props: { isMain?: boolean; isLanding?: boolean; menuOpen?: boolean } = {}, url = '/library/noa') => {
    const onOpenMenu = vi.fn();
    renderPage(
      <TopBar
        title={{ text: 'המדף של נועה', count: '3' }}
        isMain={props.isMain ?? false}
        isLanding={props.isLanding ?? false}
        menuOpen={props.menuOpen ?? false}
        onOpenMenu={onOpenMenu}
        menuButton={createRef()}
      />,
      { path: url },
    );
    return onOpenMenu;
  };

  it('goes home from a page opened by a link', () => {
    bar();
    fireEvent.click(item(t('components.topBar.back')));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it('shows the app name, not back, on the main page', () => {
    bar({ isMain: true }, '/home');
    expect(screen.getByText(t('components.topBar.appName'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('components.topBar.back') })).not.toBeInTheDocument();
  });

  it('opens the menu', () => {
    const onOpenMenu = bar({ isLanding: true, menuOpen: true });
    const menu = item(t('components.topBar.menu'));
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByRole('button', { name: t('components.topBar.back') })).not.toBeInTheDocument();
    fireEvent.click(menu);
    expect(onOpenMenu).toHaveBeenCalledOnce();
  });
});
