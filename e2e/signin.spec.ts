import type { BrowserContext, Page } from '@playwright/test';
import { RECOVERY_CODE, SESSION_KEY, type FakeWorld } from './fakes';
import { STRONG_PASSWORD, expect, reopen, test } from './fixtures';

/** SIGN 2.1–2.3 and 3.6: signing in, the guest story, and a forgotten password. */

const EMAIL = 'parent@example.com';
const PASSWORD = 'Old-pass-2026!';

const heading = (page: Page, name: string) => page.getByRole('heading', { name });

async function signIn(page: Page, email: string, password: string) {
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: 'התחברות', exact: true }).click();
}

test.describe('sign-in', () => {
  test('signs in to the main page, and the next visit skips the slides and the landing', async ({ page, world }) => {
    world.addParent(EMAIL, PASSWORD, { stories: [world.story('הדרקון שפחד מהחושך')] });
    await page.goto('/');
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole('button', { name: 'הבא' }).click();
    await page.getByRole('button', { name: 'הבא' }).click();
    await page.getByRole('button', { name: 'התחלה' }).click();
    await page.getByRole('button', { name: 'התחברות' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await signIn(page, EMAIL, PASSWORD);
    await expect(heading(page, 'מה נעשה היום?')).toBeVisible();
    await expect(page.getByText('התחברתם בהצלחה')).toBeVisible();
    await expect(page.getByText('סיפור אחד')).toBeVisible();

    const again = await reopen(page);
    await expect(again).toHaveURL(/\/$/);
    await expect(heading(again, 'מה נעשה היום?')).toBeVisible();
  });

  test('the welcome slides show once per device', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/welcome$/);
    for (const name of ['הבא', 'הבא', 'התחלה']) await page.getByRole('button', { name }).click();
    await expect(page.getByRole('button', { name: 'הרשמה' })).toBeVisible();

    const again = await reopen(page);
    await expect(again).toHaveURL(/\/$/);
    await expect(again.getByRole('button', { name: 'הרשמה' })).toBeVisible();
  });

  test('on a new device the guest link opens Create, with no dialog (SIGN 3.2)', async ({ page, context, world }) => {
    await world.skipSlides(context);
    await page.goto('/');
    await expect(page.getByText('כאורח אפשר ליצור ולקרוא סיפור. כדי לשמור אותו צריך להירשם.')).toBeVisible();
    await page.getByRole('button', { name: 'או להמשיך כאורח' }).click();
    await expect(page).toHaveURL(/\/create$/);
    await expect(page.getByRole('dialog', { name: 'נראה שאנחנו מכירים' })).toHaveCount(0);
  });

  test('after logout the device is known: the guest link opens 16 first (SIGN 3.3)', async ({ page, context, world }) => {
    world.addParent(EMAIL, PASSWORD);
    await world.skipSlides(context);
    await page.goto('/login');
    await signIn(page, EMAIL, PASSWORD);
    await expect(heading(page, 'מה נעשה היום?')).toBeVisible();

    await page.getByRole('button', { name: 'תפריט' }).click();
    await page.getByRole('button', { name: 'התנתקות' }).click();
    await page.getByRole('alertdialog', { name: 'להתנתק?' }).getByRole('button', { name: 'התנתקות' }).click();
    const guestLink = page.getByRole('button', { name: 'או להמשיך כאורח' });
    await expect(guestLink).toBeVisible();

    // It never says which account. Escape closes it, back on the guest link.
    const dialog = page.getByRole('dialog', { name: 'נראה שאנחנו מכירים' });
    await guestLink.click();
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toContainText(EMAIL);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(guestLink).toBeFocused();

    // The back button closes it too, and Landing stays.
    await guestLink.click();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/$/);
    await expect(guestLink).toBeVisible();

    await guestLink.click();
    await dialog.getByRole('button', { name: 'להמשיך כאורח' }).click();
    await expect(page).toHaveURL(/\/create$/);
  });

  test('a wrong password and an unknown address get the same message (SIGN E-10)', async ({
    page,
    context,
    world,
  }) => {
    world.addParent(EMAIL, PASSWORD);
    await world.skipSlides(context);
    await page.goto('/login');
    const message = page.getByRole('alert').filter({ hasText: 'האימייל או הסיסמה שגויים' });

    await signIn(page, EMAIL, 'Wrong-pass-2026!');
    await expect(message).toBeVisible();
    await expect(page.locator('#login-password')).toHaveValue('');

    await signIn(page, 'nobody@example.com', PASSWORD);
    await expect(message).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("a guest's story moves into the account on sign-in (SIGN 4.6)", async ({ page, context, world }) => {
    world.addParent(EMAIL, PASSWORD);
    const held = world.story('הסיפור של האורח');
    const guest = world.addGuest({ heldStory: held });
    const guestSession = await world.seedSession(context, guest);
    await world.skipSlides(context);

    await page.goto('/login');
    await signIn(page, EMAIL, PASSWORD);

    await expect(heading(page, 'מה נעשה היום?')).toBeVisible();
    await expect(page.getByText('התחברתם בהצלחה')).toBeVisible();
    await expect(page.getByText('הסיפור נוסף לספרייה הכללית')).toBeVisible();
    await expect(page.getByText('סיפור אחד')).toBeVisible();
    expect(world.callsTo('/users/me/guest-story').map((call) => call.body)).toEqual([
      { guest_token: guestSession.access_token },
    ]);
    expect(world.findByEmail(EMAIL)?.stories.map((story) => story.story_id)).toEqual([held.story_id]);
  });

  test('forgot password: code, new password, signed in', async ({ page, context, world }) => {
    world.addParent(EMAIL, PASSWORD);
    await world.skipSlides(context);
    await page.goto('/login');
    await page.locator('#login-email').fill(EMAIL);
    await page.getByRole('link', { name: 'שכחתי סיסמה' }).click();

    await expect(heading(page, 'שכחת סיסמה?')).toBeVisible();
    await expect(page.locator('#reset-email')).toHaveValue(EMAIL);
    await page.getByRole('button', { name: 'שליחת קוד' }).click();

    await expect(heading(page, 'הזינו את הקוד')).toBeVisible();
    await page.getByLabel('קוד אימות').fill(RECOVERY_CODE);

    await page.locator('#reset-password').fill(STRONG_PASSWORD);
    await expect(page.getByRole('checkbox', { name: 'לנתק את כל המכשירים האחרים' })).toBeChecked();
    await page.getByRole('button', { name: 'שמירה והתחברות' }).click();

    await expect(heading(page, 'מה נעשה היום?')).toBeVisible();
    await expect(page.getByText('הסיסמה עודכנה')).toBeVisible();
    expect(world.findByEmail(EMAIL)?.password).toBe(STRONG_PASSWORD);
    expect(world.authCallsTo('/auth/v1/logout')).toHaveLength(1);
    expect(await page.evaluate((key) => window.localStorage.getItem(key) !== null, SESSION_KEY)).toBe(true);
  });

  /** Up to 04c with a guest on the device. */
  async function codeTypedAsGuest(page: Page, context: BrowserContext, world: FakeWorld) {
    world.addParent(EMAIL, PASSWORD, { stories: [world.story('הדרקון שפחד מהחושך')] });
    const guest = world.addGuest();
    await world.seedSession(context, guest);
    await world.skipSlides(context);
    await page.goto('/login');
    await page.locator('#login-email').fill(EMAIL);
    await page.getByRole('link', { name: 'שכחתי סיסמה' }).click();
    await page.getByRole('button', { name: 'שליחת קוד' }).click();
    await page.getByLabel('קוד אימות').fill(RECOVERY_CODE);
    await expect(page.locator('#reset-password')).toBeVisible();
    return guest;
  }

  const storedUserId = (page: Page) =>
    page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? '{}').user?.id as string | undefined, SESSION_KEY);

  test('forgot password: back on 04c returns to 04a, still a guest (SIGN-TBD7)', async ({ page, context, world }) => {
    const guest = await codeTypedAsGuest(page, context, world);

    await page.getByRole('button', { name: 'חזרה' }).click();
    await expect(heading(page, 'שכחת סיסמה?')).toBeVisible();
    // The code's session was ended, and the device kept the guest's.
    expect(world.authCallsTo('/auth/v1/logout')).toHaveLength(1);
    expect(await storedUserId(page)).toBe(guest.id);

    // Not signed in: the landing, not the parent's main page.
    const again = await reopen(page);
    await expect(again.getByRole('button', { name: 'הרשמה' })).toBeVisible();
    await expect(heading(again, 'מה נעשה היום?')).toHaveCount(0);
    expect(await storedUserId(again)).toBe(guest.id);
  });

  test('forgot password: reloading 04c signs nobody in', async ({ page, context, world }) => {
    const guest = await codeTypedAsGuest(page, context, world);

    await page.reload();
    await expect(heading(page, 'שכחת סיסמה?')).toBeVisible();
    expect(await storedUserId(page)).toBe(guest.id);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'הרשמה' })).toBeVisible();
    await expect(heading(page, 'מה נעשה היום?')).toHaveCount(0);
  });
});
