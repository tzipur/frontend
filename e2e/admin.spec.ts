import type { Browser, BrowserContext, Page } from '@playwright/test';
import { MFA_CODE, MFA_SECRET, type FakeWorld } from './fakes';
import { expect, test } from './fixtures';

/** ADM 2.1–2.3 and 4.1–4.5: an admin signs in with the authenticator app, then blocks, unblocks and deletes a parent. */

const STAFF_EMAIL = 'admin@example.com';
const STAFF_PASSWORD = 'Admin-pass-2026!';
const PARENT_EMAIL = 'parent@example.com';
const PARENT_PASSWORD = 'Old-pass-2026!';
const HOME = 'מה נעשה היום?';

const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const toast = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text });
const codeInput = (page: Page) => page.getByLabel('קוד מאפליקציית האימות');
/** SIGN E-10: a blocked or deleted account gets the same answer as a wrong password. */
const refused = (page: Page) => page.getByRole('alert').filter({ hasText: 'האימייל או הסיסמה שגויים' });

async function signIn(page: Page, email: string, password: string) {
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: 'התחברות', exact: true }).click();
}

/** The parent's own device: a second browser, wired to the same fakes. */
async function parentDevice(browser: Browser, baseURL: string | undefined, world: FakeWorld): Promise<BrowserContext> {
  const device = await browser.newContext({
    baseURL,
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    serviceWorkers: 'block',
  });
  await world.attach(device);
  await world.skipSlides(device);
  return device;
}

/** Opens /admin signed out: its users list sends to Login, then to the code page (37). */
async function adminSignIn(page: Page) {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fusers$/);
  await signIn(page, STAFF_EMAIL, STAFF_PASSWORD);
  await expect(page).toHaveURL(/\/admin\/mfa\?next=%2Fadmin%2Fusers$/);
  await expect(heading(page, 'כניסת מנהלים')).toBeVisible();
}

test.describe('admin pages', () => {
  test('a first sign-in sets up the authenticator; a block signs the parent out until it is lifted', async ({
    page,
    context,
    world,
    browser,
    baseURL,
  }) => {
    const parent = world.addParent(PARENT_EMAIL, PARENT_PASSWORD);
    const staff = world.addStaff(STAFF_EMAIL, STAFF_PASSWORD);
    await world.skipSlides(context);
    const device = await parentDevice(browser, baseURL, world);
    await world.seedSession(device, parent);
    const parentPage = await device.newPage();
    await parentPage.goto('/');
    await expect(heading(parentPage, HOME)).toBeVisible();

    await adminSignIn(page);
    await expect(page.getByText('סרקו את הקוד באפליקציית האימות')).toBeVisible();
    await expect(page.getByText(MFA_SECRET)).toBeVisible();
    await codeInput(page).fill(MFA_CODE);
    await expect(page).toHaveURL(/\/admin\/users$/);
    expect(staff.factors.map((factor) => factor.status)).toEqual(['verified']);

    await page.getByRole('link', { name: PARENT_EMAIL }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/users/${parent.id}$`));
    // The radio itself is hidden for screen readers only: a user presses its label.
    await page.getByText('7 ימים', { exact: true }).click();
    await expect(page.getByRole('radio', { name: '7 ימים' })).toBeChecked();
    await page.getByRole('button', { name: 'חסימה', exact: true }).click();
    await page
      .getByRole('alertdialog', { name: 'לחסום את המשתמש?' })
      .getByRole('button', { name: 'חסימה', exact: true })
      .click();
    await expect(toast(page, /^המשתמש נחסם עד/)).toBeVisible();
    await expect(page.getByRole('cell', { name: /^חסימה ל.?7 ימים$/ })).toBeVisible();

    // The parent's next call is refused (SEC-44): signed out on that device, and can't sign back in.
    await parentPage.goto('/library');
    await expect(parentPage).toHaveURL(/\/$/);
    await expect(heading(parentPage, HOME)).toHaveCount(0);
    expect(world.logouts).toEqual([{ scope: 'local', userId: parent.id }]);
    await parentPage.getByRole('button', { name: 'התחברות' }).click();
    await expect(parentPage).toHaveURL(/\/login$/);
    await signIn(parentPage, PARENT_EMAIL, PARENT_PASSWORD);
    await expect(refused(parentPage)).toBeVisible();

    await page.getByRole('button', { name: 'שחרור חסימה' }).click();
    await expect(toast(page, 'החסימה שוחררה')).toBeVisible();
    await expect(page.getByRole('cell', { name: 'שחרור חסימה' })).toBeVisible();
    expect(world.adminActions.map((row) => [row.action, row.admin_email, row.detail])).toEqual([
      ['block', STAFF_EMAIL, { duration: '7d' }],
      ['unblock', STAFF_EMAIL, null],
    ]);

    await signIn(parentPage, PARENT_EMAIL, PARENT_PASSWORD);
    await expect(heading(parentPage, HOME)).toBeVisible();
    await device.close();
  });

  test('a later sign-in asks only for the code; a wrong code, then the parent is deleted', async ({
    page,
    context,
    world,
    browser,
    baseURL,
  }) => {
    const parent = world.addParent(PARENT_EMAIL, PARENT_PASSWORD, { stories: [world.story('הינשוף והירח')] });
    world.addStaff(STAFF_EMAIL, STAFF_PASSWORD, { withAuthenticator: true });
    await world.skipSlides(context);

    await adminSignIn(page);
    await expect(page.getByText('הזינו את הקוד מאפליקציית האימות')).toBeVisible();
    await expect(page.getByText(MFA_SECRET)).toHaveCount(0);
    await codeInput(page).fill('000000');
    await expect(page.getByText('הקוד שגוי או שפג תוקפו. נסו שוב')).toBeVisible();
    await codeInput(page).fill(MFA_CODE);
    await expect(page).toHaveURL(/\/admin\/users$/);
    // The app it already has: no second setup.
    expect(world.authCalls.filter((call) => call.method === 'POST' && call.path === '/auth/v1/factors')).toEqual([]);

    await page.getByRole('link', { name: PARENT_EMAIL }).click();
    const remove = page.getByRole('button', { name: 'מחיקה', exact: true });
    await expect(remove).toBeDisabled();
    await page.locator('#admin-delete-email').fill('Parent@Example.com');
    await remove.click();
    await page
      .getByRole('alertdialog', { name: 'למחוק את המשתמש?' })
      .getByRole('button', { name: 'מחיקה', exact: true })
      .click();
    await expect(toast(page, 'המשתמש נמחק')).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/users$/);
    await expect(page.getByText('לא נמצאו משתמשים')).toBeVisible();
    expect(world.users.has(parent.id)).toBe(false);
    expect(world.adminActions.map((row) => row.action)).toEqual(['delete']);

    const device = await parentDevice(browser, baseURL, world);
    const parentPage = await device.newPage();
    await parentPage.goto('/login');
    await signIn(parentPage, PARENT_EMAIL, PARENT_PASSWORD);
    await expect(refused(parentPage)).toBeVisible();
    await device.close();
  });

  test('opened again after 30 minutes away, the app asks for the password again (ADM 2.3)', async ({
    page,
    context,
    world,
  }) => {
    world.addStaff(STAFF_EMAIL, STAFF_PASSWORD, { withAuthenticator: true });
    await world.skipSlides(context);
    await context.clock.install();

    await adminSignIn(page);
    await codeInput(page).fill(MFA_CODE);
    await expect(page).toHaveURL(/\/admin\/users$/);
    // The tab is closed, and opened again 31 minutes later: no timer ran in between.
    await page.close();
    await context.clock.fastForward('31:00');
    const back = await context.newPage();
    await back.goto('/');
    await expect(back).toHaveURL(/\/login\?next=%2F$/);
    await expect(back.locator('#login-email')).toBeVisible();
    await back.goto('/admin/users');
    await expect(back).toHaveURL(/\/login\?next=%2Fadmin%2Fusers$/);
    expect(await back.evaluate(() => localStorage.getItem('tzipur_admin_last_input'))).toBeNull();
  });

  test('the main page link opens the app: staff register a family, then use it (ADM-LCK2)', async ({
    page,
    context,
    world,
  }) => {
    world.addStaff(STAFF_EMAIL, STAFF_PASSWORD, { withAuthenticator: true });
    await world.skipSlides(context);

    await adminSignIn(page);
    await codeInput(page).fill(MFA_CODE);
    await expect(page).toHaveURL(/\/admin\/users$/);
    await page.getByRole('link', { name: 'לדף הראשי' }).click();
    // No family yet: Register asks only for the consent, then the children (REG 2.3).
    await expect(page).toHaveURL(/\/register$/);
    await page.getByRole('checkbox', { name: /אני הורה או אפוטרופוס/ }).check();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'דלג/י' }).click();
    await expect(heading(page, HOME)).toBeVisible();
    expect(world.findByEmail(STAFF_EMAIL)).toMatchObject({ registered: true, staff: true });

    // Back in the admin pages, then the main page again: no second registration.
    await page.goto('/admin/users');
    await expect(page.getByRole('link', { name: STAFF_EMAIL })).toBeVisible();
    await page.getByRole('link', { name: 'לדף הראשי' }).click();
    await expect(heading(page, HOME)).toBeVisible();
    await page.goto('/library');
    await expect(page).toHaveURL(/\/library$/);
    // The account page has no delete for a staff account.
    await page.goto('/account');
    await expect(page.getByText('שינוי סיסמה')).toBeVisible();
    await expect(page.getByText('מחיקת החשבון')).toHaveCount(0);
    expect(world.callsTo('/users/me/registration')).toHaveLength(1);
  });

  test('on a slow device, a staff account with no family still signs in to the admin pages (ADM-LCK2)', async ({
    page,
    context,
    world,
  }) => {
    world.addStaff(STAFF_EMAIL, STAFF_PASSWORD, { withAuthenticator: true });
    await world.skipSlides(context);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fusers$/);
    // A slow phone: the family check, run from Login, could answer before the admin page opened, and opened Register.
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 10 });
    await signIn(page, STAFF_EMAIL, STAFF_PASSWORD);
    await expect(page).toHaveURL(/\/admin\/mfa\?next=%2Fadmin%2Fusers$/, { timeout: 15_000 });
    await expect(heading(page, 'כניסת מנהלים')).toBeVisible({ timeout: 15_000 });
  });

  test('the main page link asks for the family again when the check at sign-in failed (ADM-LCK2)', async ({
    page,
    context,
    world,
  }) => {
    // A staff account that already has a family.
    world.addStaff(STAFF_EMAIL, STAFF_PASSWORD, { withAuthenticator: true }).registered = true;
    await world.skipSlides(context);
    // The server is still waking up when the staff account signs in: the first check fails.
    let failed = 0;
    await page.route('**/users/me', async (route) => {
      if (route.request().method() !== 'GET' || failed > 0) return route.fallback();
      failed += 1;
      await route.fulfill({ status: 503, body: '{}' });
    });

    await adminSignIn(page);
    await codeInput(page).fill(MFA_CODE);
    await expect(page).toHaveURL(/\/admin\/users$/);
    // The check at sign-in runs alongside the code step; wait until it has failed.
    await expect.poll(() => failed).toBe(1);
    await page.getByRole('link', { name: 'לדף הראשי' }).click();
    // The main screen, not Landing: only the link's own check marks the device signed in.
    await expect(heading(page, HOME)).toBeVisible();
  });

  test('a parent who opens /admin gets the not-found page, and no admin call is made', async ({
    page,
    context,
    world,
  }) => {
    const parent = world.addParent(PARENT_EMAIL, PARENT_PASSWORD);
    await world.seedSession(context, parent);
    await world.skipSlides(context);

    await page.goto('/admin/users');
    await expect(heading(page, 'הדף לא נמצא')).toBeVisible();
    expect(world.backendCalls.filter((call) => call.path.startsWith('/admin'))).toEqual([]);
  });
});
