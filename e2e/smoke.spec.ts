import { expect, test } from '@playwright/test';

test('the built site loads and shows the app name', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle('Flashcards');
  await expect(page.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeVisible();
});
