import type { Page } from '@playwright/test';
import { SIGNUP_CODE, TERMS_VERSION } from './fakes';
import { STRONG_PASSWORD, expect, reopen, test } from './fixtures';

/** REG 2.1–2.3: email, code, password and children, against the fakes. */

const EMAIL = 'parent@example.com';

const heading = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 });

/** Screen 03a: the email and the terms box. */
async function sendCode(page: Page, email = EMAIL) {
  await expect(heading(page, 'נתחיל באימייל')).toBeVisible();
  await page.getByLabel('אימייל').fill(email);
  await page.getByRole('checkbox', { name: /אני הורה או אפוטרופוס/ }).check();
  await page.getByRole('button', { name: 'שליחת קוד' }).click();
  await expect(heading(page, 'בדקו את המייל')).toBeVisible();
}

/** Screen 03b: six digits submit by themselves. */
async function enterCode(page: Page, code = SIGNUP_CODE) {
  await page.getByLabel('קוד אימות').fill(code);
}

/** Screen 03c. */
async function choosePassword(page: Page) {
  await expect(heading(page, 'בחרו סיסמה')).toBeVisible();
  await page.locator('#reg-password').fill(STRONG_PASSWORD);
  await page.getByRole('button', { name: 'יצירת החשבון' }).click();
}

test.describe('registration', () => {
  test('first visit: slides, landing, then all four steps without children', async ({ page, world }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole('button', { name: 'הבא' }).click();
    await page.getByRole('button', { name: 'הבא' }).click();
    await page.getByRole('button', { name: 'התחלה' }).click();
    await page.getByRole('button', { name: 'הרשמה' }).click();
    await expect(page).toHaveURL(/\/register$/);

    await sendCode(page);
    await enterCode(page);
    await choosePassword(page);
    await expect(heading(page, 'ספרו לנו על הילדים')).toBeVisible();
    await page.getByRole('button', { name: 'דלג/י' }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(heading(page, 'מה נעשה היום?')).toBeVisible();
    await expect(page.getByText('ההרשמה הושלמה, ברוכים הבאים!')).toBeVisible();

    // A guest session was opened behind the CAPTCHA, then given the address.
    expect(world.authCallsTo('/auth/v1/signup')).toHaveLength(1);
    expect(world.callsTo('/users/me/registration').map((call) => call.body)).toEqual([
      { terms_version: TERMS_VERSION, marketing_opt_in: false },
    ]);
    expect(world.callsTo('/users/me/children')).toEqual([]);
    const user = world.findByEmail(EMAIL);
    expect(user).toMatchObject({ registered: true, isAnonymous: false, password: STRONG_PASSWORD });
  });

  test('a child saved in step 4 is sent with the account', async ({ page, context, world }) => {
    await world.skipSlides(context);
    await page.goto('/register');
    await sendCode(page);
    await enterCode(page);
    await choosePassword(page);
    await expect(heading(page, 'ספרו לנו על הילדים')).toBeVisible();

    const year = new Date().getFullYear() - 6;
    await page.locator('#child-0-nickname').fill('נועה');
    await page.locator('#child-0-year').selectOption(String(year));
    await page.getByRole('button', { name: 'בת' }).click();
    await page.getByLabel('תחום עניין חדש').fill('ציור');
    await page.getByLabel('תחום עניין חדש').press('Enter');
    await expect(page.getByRole('button', { name: 'שמירה וסיום' })).toBeVisible();
    await page.getByRole('button', { name: 'שמירת הילד/ה' }).click();

    await expect(page.getByRole('region', { name: 'כבר במשפחה' })).toContainText('נועה');
    await expect(page.locator('#child-0-nickname')).toHaveCount(0);
    await page.getByRole('button', { name: 'סיום', exact: true }).click();

    await expect(heading(page, 'מה נעשה היום?')).toBeVisible();
    expect(world.callsTo('/users/me/children')).toHaveLength(1);
    // Her shelf is in the library at once, before any story is written for her.
    await page.getByRole('link', { name: /הספרייה/ }).click();
    await expect(page.getByRole('link', { name: /המדף של נועה/ })).toContainText('0 סיפורים');
    const [call] = world.callsTo('/users/me/children');
    expect(call.body).toEqual({
      children: [
        {
          child_nickname: 'נועה',
          birth_year: year,
          gender: 'girl',
          avatar_id: expect.any(String),
          interests: ['ציור'],
        },
      ],
    });
  });

  test('a wrong code shows E-20 in place, the right one goes on', async ({ page, context, world }) => {
    await world.skipSlides(context);
    await page.goto('/register');
    await sendCode(page);
    await enterCode(page, '000000');
    await expect(page.getByRole('alert').filter({ hasText: 'הקוד שגוי או שפג תוקפו' })).toBeVisible();
    await enterCode(page);
    await expect(heading(page, 'בחרו סיסמה')).toBeVisible();
  });

  test('a new code can be asked for after 60 seconds', async ({ page, context, world }) => {
    await world.skipSlides(context);
    await page.clock.install();
    await page.goto('/register');
    await sendCode(page);
    await expect(page.getByRole('timer')).toBeVisible();
    await expect(page.getByRole('button', { name: 'שליחת קוד חדש' })).toHaveCount(0);

    await page.clock.fastForward('01:01');
    await page.getByRole('button', { name: 'שליחת קוד חדש' }).click();
    await expect(page.getByText('שלחנו קוד חדש')).toBeVisible();
    expect(world.authCallsTo('/auth/v1/resend')).toHaveLength(1);
  });

  test('an address that has an account: same screens, a notice, and the E-13 hint', async ({
    page,
    context,
    world,
  }) => {
    world.addParent('taken@example.com', 'Other-pass-9!');
    await world.skipSlides(context);
    await page.clock.install();
    await page.goto('/register');
    await sendCode(page, 'taken@example.com');

    // REG 4.8: the owner of the address gets an email; the screen looks the same as for a new address.
    await expect.poll(() => world.callsTo('/users/me/registration/existing-account').map((c) => c.body)).toEqual([
      { email: 'taken@example.com' },
    ]);
    const hint = page.getByText(/לא קיבלתם קוד\? ייתכן שכבר יש לכם חשבון/);
    await expect(hint).toHaveCount(0);

    await page.clock.fastForward('01:01');
    await expect(hint).toBeVisible();
    await page.getByRole('link', { name: 'להתחברות' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('#login-email')).toHaveValue('taken@example.com');
  });

  test('closed at the password step: reopening continues there (REG 2.3)', async ({ page, context, world }) => {
    await world.skipSlides(context);
    await page.goto('/register');
    await sendCode(page);
    await enterCode(page);
    await expect(heading(page, 'בחרו סיסמה')).toBeVisible();

    const again = await reopen(page);
    await expect(again).toHaveURL(/\/register$/);
    await expect(heading(again, 'בחרו סיסמה')).toBeVisible();
    await choosePassword(again);
    await expect(heading(again, 'ספרו לנו על הילדים')).toBeVisible();
  });

  test('the account call fails twice: E-22, and reopening finishes it', async ({ page, context, world }) => {
    await world.skipSlides(context);
    world.registrationFailures = 2;
    await page.goto('/register');
    await sendCode(page);
    await enterCode(page);
    await choosePassword(page);

    // One silent retry, then the retry screen.
    await expect(heading(page, 'כמעט סיימנו')).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'לא הצלחנו להשלים את ההרשמה. נסו שוב' })).toBeVisible();
    expect(world.callsTo('/users/me/registration')).toHaveLength(2);

    const again = await reopen(page);
    await expect(heading(again, 'ספרו לנו על הילדים')).toBeVisible();
    expect(world.findByEmail(EMAIL)?.registered).toBe(true);
  });

  test('a refused CAPTCHA, after one silent retry, shows E-04 and stays on the email step', async ({
    page,
    context,
    world,
  }) => {
    await world.skipSlides(context);
    world.captchaRejections = 2;
    await page.goto('/register');
    await page.getByLabel('אימייל').fill(EMAIL);
    await page.getByRole('checkbox', { name: /אני הורה או אפוטרופוס/ }).check();
    await page.getByRole('button', { name: 'שליחת קוד' }).click();

    await expect(page.getByText('לא הצלחנו לוודא שאתם לא רובוט. נסו שוב')).toBeVisible();
    await expect(heading(page, 'נתחיל באימייל')).toBeVisible();
    expect(world.authCallsTo('/auth/v1/signup')).toHaveLength(2);
  });
});
