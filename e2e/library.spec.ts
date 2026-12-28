import type { BrowserContext, Page } from '@playwright/test';
import { APP_ORIGIN } from './fakes';
import { expect, test } from './fixtures';

/** LIB 2.3, 3.2, 3.3, 3.7, 4.2–4.6: ready to read, saving to a shelf, and the shelves. */

const EMAIL = 'parent@example.com';
const PASSWORD = 'Old-pass-2026!';

const heading = (page: Page, name: string) => page.getByRole('heading', { name });

/** The one-chapter fake story: its title page, its text, then the end page. */
async function readToEnd(page: Page) {
  const next = page.getByRole('button', { name: 'לעמוד הבא' });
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

test.describe('a shelf: search, sort and filter, and story actions (LIB 2.4, 3.4–3.7, 4.3–4.5)', () => {
  test('a parent stars a story, tags it, finds it, duplicates one and deletes one', async ({ page, context, world }) => {
    const noa = world.child('נועה');
    const yoav = world.child('יואב', 'fox');
    const dragon = world.story('הדרקון שפחד מהחושך', { created_for: noa.child_user_id as string });
    const rabbit = world.story('ארנב בגן', { created_for: noa.child_user_id as string, created_at: '2026-12-02T18:00:00Z' });
    const parent = world.addParent(EMAIL, PASSWORD, { children: [noa, yoav], stories: [dragon, rabbit] });
    await world.seedSession(context, parent);
    await world.skipSlides(context);

    await page.goto(`/library/shelf/${noa.child_user_id}`);
    await expect(heading(page, 'המדף של נועה')).toBeVisible();
    const card = (title: string) => page.getByRole('listitem').filter({ hasText: title });
    const actionsFor = async (title: string) => {
      await page.getByRole('button', { name: `פעולות לסיפור ${title}` }).click();
      const sheet = page.getByRole('dialog', { name: title });
      await expect(sheet).toBeVisible();
      return sheet;
    };

    // The star (3.4).
    const star = card('הדרקון שפחד מהחושך').getByRole('button', { name: 'הוספה למועדפים' });
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => dragon.is_favorite).toBe(true);

    // Tags (21).
    await (await actionsFor('הדרקון שפחד מהחושך')).getByRole('button', { name: /עריכת תגיות/ }).click();
    const tags = page.getByRole('dialog', { name: 'תגיות לסיפור' });
    await tags.getByLabel('תגית חדשה').fill('שינה');
    await tags.getByLabel('תגית חדשה').press('Enter');
    await expect(tags.getByRole('button', { name: 'הסרת התגית שינה' })).toBeVisible();
    await tags.getByRole('button', { name: 'שמירה' }).click();
    await expect(tags).toBeHidden();
    await expect(card('הדרקון שפחד מהחושך')).toContainText('שינה');
    expect(world.callsTo(`/users/me/stories/${dragon.story_id}`, 'PATCH').map((call) => call.body)).toEqual([
      { is_favorite: true },
      { labels: ['שינה'] },
    ]);

    // Search ignores nikud (2.4).
    await page.getByRole('searchbox', { name: 'חיפוש במדף' }).fill('חוֹשֶׁךְ');
    await expect(page.getByRole('status').filter({ hasText: 'נמצא סיפור אחד' })).toBeVisible();
    await expect(card('ארנב בגן')).toHaveCount(0);
    await page.getByRole('searchbox', { name: 'חיפוש במדף' }).fill('');
    await expect(card('ארנב בגן')).toBeVisible();

    // Favorites only (19), then the chip takes it off.
    await page.getByRole('button', { name: 'מיון וסינון' }).click();
    const filters = page.getByRole('dialog', { name: 'מיון וסינון' });
    await filters.getByText('מועדפים בלבד').click();
    await filters.getByRole('button', { name: 'הצגת סיפור אחד' }).click();
    await expect(filters).toBeHidden();
    await expect(card('ארנב בגן')).toHaveCount(0);
    await page.getByRole('button', { name: 'הסרת מועדפים' }).click();
    await expect(card('ארנב בגן')).toBeVisible();

    // Duplicate to another shelf (22).
    await (await actionsFor('ארנב בגן')).getByRole('button', { name: 'שכפול' }).click();
    const picker = page.getByRole('dialog', { name: 'לשכפל לאיזה מדף?' });
    await picker.getByText('המדף של יואב', { exact: true }).click();
    await picker.getByRole('button', { name: 'שכפול' }).click();
    await expect(page.getByText('הסיפור שוכפל למדף של יואב')).toBeVisible();
    await expect(picker).toBeHidden();
    expect(world.callsTo(`/users/me/stories/${rabbit.story_id}/duplicate`).map((call) => call.body)).toEqual([
      { created_for: yoav.child_user_id },
    ]);
    expect(parent.stories.filter((story) => story.title === 'ארנב בגן').map((story) => story.created_for)).toEqual([
      noa.child_user_id,
      yoav.child_user_id,
    ]);

    // Delete, after the question (20).
    await (await actionsFor('ארנב בגן')).getByRole('button', { name: 'מחיקה' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'למחוק את הסיפור?' });
    await expect(confirm).toContainText('"ארנב בגן" יימחק מהספרייה');
    await expect(confirm.getByRole('button', { name: 'ביטול' })).toBeFocused();
    await confirm.getByRole('button', { name: 'מחיקה' }).click();
    await expect(page.getByText('הסיפור נמחק')).toBeVisible();
    await expect(card('ארנב בגן')).toHaveCount(0);
    expect(world.callsTo(`/users/me/stories/${rabbit.story_id}`, 'DELETE')).toHaveLength(1);
  });

  test.describe('on a phone', () => {
    test.use({ hasTouch: true });

    test('back and a swipe down close the sheets, and the shelf stays (3.4)', async ({ page, context, world }) => {
      const noa = world.child('נועה');
      const parent = world.addParent(EMAIL, PASSWORD, {
        children: [noa],
        stories: [world.story('הדרקון שפחד מהחושך', { created_for: noa.child_user_id as string })],
      });
      await world.seedSession(context, parent);
      await world.skipSlides(context);
      const shelf = `/library/shelf/${noa.child_user_id}`;
      await page.goto(shelf);
      await expect(heading(page, 'המדף של נועה')).toBeVisible();

      // Back closes sort and filter (19).
      await page.getByRole('button', { name: 'מיון וסינון' }).click();
      const filters = page.getByRole('dialog', { name: 'מיון וסינון' });
      await expect(filters).toBeVisible();
      await page.goBack();
      await expect(filters).toBeHidden();
      await expect(page).toHaveURL(shelf);

      // The tags (21) opened from the actions (20): one back closes both.
      const actions = page.getByRole('dialog', { name: 'הדרקון שפחד מהחושך' });
      await page.getByRole('button', { name: 'פעולות לסיפור הדרקון שפחד מהחושך' }).click();
      await actions.getByRole('button', { name: /עריכת תגיות/ }).click();
      const tags = page.getByRole('dialog', { name: 'תגיות לסיפור' });
      await expect(tags).toBeVisible();
      await page.goBack();
      await expect(tags).toBeHidden();
      await expect(actions).toHaveCount(0);
      await expect(heading(page, 'המדף של נועה')).toBeVisible();
      await expect(page).toHaveURL(shelf);

      // A finger pulls the actions down, and lets go.
      await page.getByRole('button', { name: 'פעולות לסיפור הדרקון שפחד מהחושך' }).click();
      await expect(actions).toBeVisible();
      const finger = (clientY: number) => [{ identifier: 1, clientX: 200, clientY }];
      await actions.dispatchEvent('touchstart', { touches: finger(500) });
      await actions.dispatchEvent('touchmove', { touches: finger(650) });
      await actions.dispatchEvent('touchmove', { touches: finger(800) });
      await actions.dispatchEvent('touchend', { touches: [] });
      await expect(actions).toBeHidden();
      await expect(heading(page, 'המדף של נועה')).toBeVisible();
      await expect(page).toHaveURL(shelf);
    });
  });

  test("the library's search shows one grid, each card naming its shelf", async ({ page, context, world }) => {
    const noa = world.child('נועה');
    const parent = world.addParent(EMAIL, PASSWORD, {
      children: [noa],
      stories: [
        world.story('הדרקון שפחד מהחושך', { created_for: noa.child_user_id as string }),
        world.story('לילה של חושך', { created_at: '2026-12-02T18:00:00Z' }),
        world.story('ארנב בגן'),
        world.ready('החושך הנעים'),
      ],
    });
    await world.seedSession(context, parent);
    await world.skipSlides(context);

    await page.goto('/library');
    await page.getByRole('searchbox', { name: 'חיפוש לפי שם או תגית' }).fill('חושך');
    await expect(page.getByRole('status').filter({ hasText: 'נמצאו 2 סיפורים' })).toBeVisible();
    // Ready stories are never searched.
    await expect(page.getByRole('region', { name: 'מוכנים לקריאה' })).toHaveCount(0);
    await expect(page.getByRole('listitem').filter({ hasText: 'הדרקון שפחד מהחושך' })).toContainText('המדף של נועה');
    await expect(page.getByRole('listitem').filter({ hasText: 'לילה של חושך' })).toContainText('ספרייה כללית');
    await expect(page.getByRole('listitem').filter({ hasText: 'ארנב בגן' })).toHaveCount(0);
  });
});
