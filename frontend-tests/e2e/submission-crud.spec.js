import { expect, test } from '@playwright/test';

// One answer from start to end, through the real page, Nginx, backend and
// PostgreSQL. Nothing is mocked: page.reload() and the instructor's view can
// only show what the database holds.
const COURSE = 'ساختمان داده‌ها';
const ASSIGNMENT = 'تمرین ۲: پشته';

async function chooseUser(page, name) {
  const option = page.locator('#demo-user option', { hasText: name });
  await page.locator('#demo-user').selectOption(await option.getAttribute('value'));
}

async function openAssignment(page) {
  await page.goto('/');
  await chooseUser(page, 'سارا احمدی');
  await page.locator('#app article', { hasText: COURSE }).getByRole('link').click();
  await page.locator('article', { hasText: ASSIGNMENT }).getByRole('link', { name: 'مشاهده تکلیف' }).click();
  await expect(page.getByRole('heading', { name: ASSIGNMENT })).toBeVisible();
}

test('a student creates, sees, edits and deletes an answer', async ({ page }) => {
  const first = `پشته با آرایه ${Date.now()}`;
  const second = `${first} (ویرایش شده)`;
  const answer = page.locator('.answer-text');

  await openAssignment(page);

  await test.step('create', async () => {
    await expect(page.getByRole('heading', { name: 'ارسال پاسخ' })).toBeVisible();
    await page.getByLabel('متن پاسخ').fill(first);
    await page.getByRole('button', { name: 'ثبت پاسخ' }).click();
    await expect(answer).toHaveText(first);
  });

  await test.step('read: after a reload, and as the instructor', async () => {
    await page.reload();
    await expect(answer).toHaveText(first);
    await chooseUser(page, 'دکتر رضایی');
    await expect(page.getByRole('row', { name: 'سارا احمدی' })).toContainText(first);
    await chooseUser(page, 'سارا احمدی');
    await expect(answer).toHaveText(first);
  });

  await test.step('update', async () => {
    await page.getByLabel('متن پاسخ').fill(second);
    await page.getByRole('button', { name: 'ثبت پاسخ' }).click();
    await expect(answer).toHaveText(second);
    await page.reload();
    await expect(answer).toHaveText(second);
  });

  await test.step('delete', async () => {
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'حذف پاسخ' }).click();
    await expect(page.getByRole('heading', { name: 'ارسال پاسخ' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'ارسال پاسخ' })).toBeVisible();
    await expect(answer).toHaveCount(0);
  });
});
