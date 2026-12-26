import type { BrowserContext, Page } from '@playwright/test';
import { APP_ORIGIN } from './fakes';
import { expect, test } from './fixtures';

/** LIB 2.3, 3.2, 3.3, 3.7, 4.2–4.6: ready to read, saving to a shelf, and the shelves. */

const EMAIL = 'parent@example.com';
const PASSWORD = 'Old-pass-2026!';

const heading = (page: Page, name: string) => page.getByRole('heading', { name });

/** The one-chapter fake story: its title page, its text, then the end page. */
async function readToEnd(page: Page) {
  // The page-turn arrows have no name yet; the next one is the arrow at the page's end edge.
  const next = page.locator('button.end-4:has(svg.lucide-chevron-left)');
  // While a page turns, the old page and its arrow are still there: wait for one.
  await expect(heading(page, 'ההתחלה')).toBeVisible();
  await expect(next).toHaveCount(1);
  await next.click();
  await expect(page.getByText('היה היה פעם סיפור קצר.')).toBeVisible();
  await expect(next).toHaveCount(1);
  await next.click();
  await expect(heading(page, 'הסוף...')).toBeVisible();
}

/** The picker (22): choose a shelf and confirm. */
async function pickShelf(page: Page, shelf: string) {
  const picker = page.getByRole('dialog', { name: 'לשמור באיזה מדף?' });
  await expect(picker).toBeVisible();
  await picker.getByText(shelf, { exact: true }).click();
  await picker.getByRole('button', { name: 'שמירה' }).click();
  await expect(picker).toBeHidden();
}

/** This device had an account, so Save sends a visitor to login rather than register. */
async function knownDevice(context: BrowserContext) {
  await context.addInitScript((origin) => {
    if (window.location.origin === origin) window.localStorage.setItem('tzipur_known_user', '1');
  }, APP_ORIGIN);
}

test.describe('library and shelves', () => {
  test('a parent reads a ready story to the end and saves it to the shelf they choose', async ({
    page,
    context,
    world,
  }) => {
    const noa = world.child('נועה');
    const yoav = world.child('יואב', 'fox');
    const ready = world.ready('הינשוף והירח');
    const parent = world.addParent(EMAIL, PASSWORD, {
      children: [noa, yoav],
      stories: [world.story('הדרקון שפחד מהחושך', { created_for: noa.child_user_id as string }), ready],
    });
    await world.seedSession(context, parent);
    await world.skipSlides(context);

    await page.goto('/library');
    await expect(heading(page, 'הספרייה')).toBeVisible();
    const readyList = page.getByRole('region', { name: 'מוכנים לקריאה' });
    await expect(readyList).toContainText('הינשוף והירח');
    await expect(readyList).toContainText('נשארו 5 ימים');
    // Not read to the end yet: nothing to save.
    await expect(readyList.getByRole('button', { name: 'שמירה' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /המדף של נועה/ })).toContainText('סיפור אחד');

    await readyList.getByRole('link', { name: /הינשוף והירח/ }).click();
    await expect(page).toHaveURL(new RegExp(`/read/${ready.story_id}$`));
    await readToEnd(page);
    await expect.poll(() => world.callsTo(`/users/me/stories/${ready.story_id}/reads`).length).toBe(1);

    await page.getByRole('button', { name: 'שמירת הסיפור' }).click();
    await pickShelf(page, 'המדף של יואב');
    await expect(page.getByRole('status').filter({ hasText: 'הסיפור נשמר בספרייה' })).toBeVisible();
    await expect(page.getByText('הסיפור נשמר במדף של יואב')).toBeVisible();
    expect(world.callsTo(`/users/me/stories/${ready.story_id}/save`).map((call) => call.body)).toEqual([
      { created_for: yoav.child_user_id },
    ]);

    await page.goto('/library');
    await expect(page.getByRole('region', { name: 'מוכנים לקריאה' })).toHaveCount(0);
    await page.getByRole('link', { name: /המדף של יואב/ }).click();
    await expect(page).toHaveURL(new RegExp(`/library/shelf/${yoav.child_user_id}$`));
    await expect(heading(page, 'המדף של יואב')).toBeVisible();
    const card = page.getByRole('listitem').filter({ hasText: 'הינשוף והירח' });
    await expect(card).toContainText('נקרא פעם אחת');
    await expect(page.getByRole('link', { name: 'סיפור חדש ליואב' })).toBeVisible();
  });

  test("a ready story made for a child saves straight to that child's shelf", async ({ page, context, world }) => {
    const noa = world.child('נועה');
    const ready = world.ready('הינשוף והירח', { created_for: noa.child_user_id as string, read_count: 1 });
    const parent = world.addParent(EMAIL, PASSWORD, { children: [noa, world.child('יואב', 'fox')], stories: [ready] });
    await world.seedSession(context, parent);
    await world.skipSlides(context);

    await page.goto('/library');
    const readyList = page.getByRole('region', { name: 'מוכנים לקריאה' });
    await expect(readyList).toContainText('לנועה · נשארו 5 ימים');
    await readyList.getByRole('button', { name: 'שמירה' }).click();

    await expect(page.getByText('הסיפור נשמר במדף של נועה')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(readyList).toHaveCount(0);
    await expect(page.getByRole('link', { name: /המדף של נועה/ })).toContainText('סיפור אחד');
    // No body: the server puts it on the shelf it was made for.
    expect(world.callsTo(`/users/me/stories/${ready.story_id}/save`).map((call) => call.body)).toEqual([null]);
  });

  test("a guest's Save goes through login, then asks which shelf (LIB 2.3)", async ({ page, context, world }) => {
    const noa = world.child('נועה');
    const parent = world.addParent(EMAIL, PASSWORD, { children: [noa] });
    const held = world.ready('הסיפור של האורח');
    const guest = world.addGuest({ heldStory: held });
    await world.seedSession(context, guest);
    await world.skipSlides(context);
    await knownDevice(context);

    await page.goto(`/read/${held.story_id}`);
    await readToEnd(page);
    await page.getByRole('button', { name: 'שמירת הסיפור' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(world.callsTo(`/users/me/stories/${held.story_id}/save`)).toEqual([]);

    await page.locator('#login-email').fill(EMAIL);
    await page.locator('#login-password').fill(PASSWORD);
    await page.getByRole('button', { name: 'התחברות', exact: true }).click();
    await expect(heading(page, 'מה נעשה היום?')).toBeVisible();
    await expect(page.getByText('הסיפור נוסף לספרייה הכללית')).toBeVisible();

    await expect(page.getByRole('dialog', { name: 'לשמור באיזה מדף?' })).toContainText('הסיפור של האורח');
    await pickShelf(page, 'המדף של נועה');
    await expect(page.getByText('הסיפור נשמר במדף של נועה')).toBeVisible();
    expect(world.callsTo(`/users/me/stories/${held.story_id}`, 'PATCH').map((call) => call.body)).toEqual([
      { created_for: noa.child_user_id },
    ]);
    expect(parent.stories.map((story) => [story.story_id, story.created_for])).toEqual([
      [held.story_id, noa.child_user_id],
    ]);

    // The wish is used up: the next visit asks nothing.
    await page.goto('/');
    await expect(heading(page, 'מה נעשה היום?')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
