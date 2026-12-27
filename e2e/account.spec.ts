import type { Page } from '@playwright/test';
import { SIGNUP_CODE } from './fakes';
import { expect, STRONG_PASSWORD, test } from './fixtures';

/** KIDS 14/15, ACC 08/11/12/13a and PROF 24/25/13b/13c: the account, the children and the help pages. */

const EMAIL = 'parent@example.com';
const PASSWORD = 'Old-pass-2026!';

const heading = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 });
const toast = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });

async function fromMenu(page: Page, item: string) {
  await page.getByRole('button', { name: 'תפריט' }).click();
  await page.getByRole('dialog', { name: 'תפריט' }).getByRole('button', { name: item }).click();
}

test.describe('account and children', () => {
  test('a parent edits a child, adds one and removes one with their stories', async ({ page, context, world }) => {
    const noa = world.child('נועה');
    const yoav = world.child('יואב', 'fox');
    const parent = world.addParent(EMAIL, PASSWORD, {
      children: [noa, yoav],
      stories: [world.story('הדרקון שפחד מהחושך', { created_for: yoav.child_user_id as string }), world.story('סיפור כללי')],
    });
    await world.seedSession(context, parent);
    await world.skipSlides(context);

    await page.goto('/');
    await fromMenu(page, 'החשבון שלי');
    await expect(heading(page, 'החשבון שלי')).toBeAttached();
    await expect(page.getByText(EMAIL)).toBeVisible();
    await page.getByRole('link', { name: /הילדים שלי/ }).click();
    await expect(page).toHaveURL(/\/children$/);
    await expect(heading(page, 'הילדים שלי 2/5')).toBeAttached();

    await page.getByRole('button', { name: /^נועה,/ }).click();
    await page.getByLabel('כינוי').fill('נוני');
    await page.getByRole('button', { name: 'שמירה' }).click();
    await expect(toast(page, 'הפרטים של נוני נשמרו')).toBeVisible();
    expect(world.users.get(parent.id)!.children.map((child) => child.child_nickname)).toEqual(['נוני', 'יואב']);

    await page.getByRole('button', { name: 'הוספת ילד/ה' }).click();
    await page.getByLabel('כינוי').fill('תמר');
    await page.getByLabel('שנת לידה').selectOption('2020');
    await page.getByRole('button', { name: 'שמירה' }).click();
    await expect(toast(page, 'הפרטים של תמר נשמרו')).toBeVisible();
    await expect(heading(page, 'הילדים שלי 3/5')).toBeAttached();

    await page.getByRole('button', { name: /^יואב,/ }).click();
    await page.getByRole('button', { name: 'מחיקת יואב' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'למחוק את יואב?' });
    await expect(dialog).toContainText('מה לעשות עם הסיפור?');
    await dialog.getByLabel('למחוק אותם לצמיתות').check();
    await dialog.getByRole('button', { name: 'מחיקת יואב' }).click();
    await expect(toast(page, 'הפרטים של יואב נמחקו')).toBeVisible();
    const left = world.users.get(parent.id)!;
    expect(left.children.map((child) => child.child_nickname)).toEqual(['נוני', 'תמר']);
    expect(left.stories.map((story) => story.title)).toEqual(['סיפור כללי']);
    expect(world.backendCalls.filter((call) => call.method === 'DELETE').map((call) => call.path))
      .toEqual([`/users/me/children/${yoav.child_user_id}`]);
  });

  test('a parent changes the email with a code from each address', async ({ page, context, world }) => {
    const parent = world.addParent(EMAIL, PASSWORD);
    await world.seedSession(context, parent);
    await world.skipSlides(context);

    await page.goto('/account');
    await page.getByRole('link', { name: 'שינוי אימייל' }).click();
    await page.getByLabel('כתובת חדשה', { exact: true }).fill('new@example.com');
    await page.getByRole('button', { name: 'שליחת קודים' }).click();
    await expect(page.getByText('כדי להגן על החשבון שלחנו קוד לשתי הכתובות')).toBeVisible();
    await page.getByLabel(`קוד מהכתובת הנוכחית ${EMAIL}`).fill(SIGNUP_CODE);
    await page.getByLabel('קוד מהכתובת החדשה new@example.com').fill(SIGNUP_CODE);
    await page.getByRole('button', { name: 'אישור השינוי' }).click();

    await expect(toast(page, 'כתובת האימייל עודכנה')).toBeVisible();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByText('new@example.com')).toBeVisible();
    expect(world.users.get(parent.id)!.email).toBe('new@example.com');
  });

  test('a parent changes the password and logs out the other devices', async ({ page, context, world }) => {
    const parent = world.addParent(EMAIL, PASSWORD);
    await world.seedSession(context, parent);
    await world.skipSlides(context);

    await page.goto('/account');
    await page.getByRole('link', { name: 'שינוי סיסמה' }).click();
    await page.getByLabel('סיסמה נוכחית').fill(PASSWORD);
    await page.getByLabel('סיסמה חדשה', { exact: true }).fill(STRONG_PASSWORD);
    await page.getByRole('button', { name: 'שמירה' }).click();

    await expect(toast(page, 'הסיסמה עודכנה')).toBeVisible();
    await expect(page).toHaveURL(/\/account$/);
    expect(world.users.get(parent.id)!.password).toBe(STRONG_PASSWORD);
    expect(world.logouts.map((logout) => logout.scope)).toContain('others');
  });

  test('a parent deletes the account with the password', async ({ page, context, world }) => {
    const parent = world.addParent(EMAIL, PASSWORD, { children: [world.child('נועה')], stories: [world.story('הינשוף והירח')] });
    await world.seedSession(context, parent);
    await world.skipSlides(context);

    await page.goto('/account');
    await page.getByRole('link', { name: 'מחיקת החשבון' }).click();
    await expect(page.getByText('כל הסיפורים וכל התמונות יימחקו (סיפור אחד)')).toBeVisible();
    await expect(page.getByText('פרטי הילדים והמדפים שלהם יימחקו (ילד אחד)')).toBeVisible();
    const submit = page.getByRole('button', { name: 'מחיקת החשבון' });
    await page.getByLabel('הזינו סיסמה לאישור').fill(PASSWORD);
    await expect(submit).toBeDisabled();
    await page.getByLabel('אני מבין/ה שהפעולה אינה הפיכה').check();
    await submit.click();

    await expect(toast(page, 'החשבון נמחק')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    expect(world.users.has(parent.id)).toBe(false);
  });
});

test.describe('help and contact', () => {
  test('a visitor reads the tips and the FAQ, then writes to us', async ({ page, context, world }) => {
    await world.skipSlides(context);
    await page.goto('/');
    await fromMenu(page, 'טיפים לסיפור מוצלח');
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(5);

    await fromMenu(page, 'שאלות ותשובות');
    await page.getByRole('button', { name: 'לא קיבלתי קוד במייל' }).click();
    await expect(page.getByText(/כדאי לבדוק בתיקיית הספאם/)).toBeVisible();
    await page.getByRole('link', { name: 'צרו קשר' }).click();

    await expect(page).toHaveURL(/\/contact$/);
    await page.getByLabel('נושא').selectOption('technical');
    await page.getByLabel('הודעה').fill('הקוד לא הגיע');
    await page.getByLabel('אימייל לתשובה (לא חובה)').fill('dana@example.com');
    await page.getByRole('button', { name: 'שליחה' }).click();

    await expect(page.getByText('ההודעה נשלחה, תודה!')).toBeVisible();
    await expect(page.getByText('dana@example.com')).toBeVisible();
    expect(world.contactMessages).toEqual([
      expect.objectContaining({ topic: 'technical', message: 'הקוד לא הגיע', reply_email: 'dana@example.com', from: null }),
    ]);
  });
});
