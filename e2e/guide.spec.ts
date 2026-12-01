// S14: the Guide has four recipes, each with Study this; the photo prompt with a copy button; and
// a link to the spec.
import { expect, test } from '@playwright/test';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('S14: four recipes with Study this, the photo prompt with a copy button, and the spec link', async ({ page }) => {
  await page.goto('#/guide');
  await expect(page.getByRole('heading', { level: 2, name: 'Guide' })).toBeVisible();

  for (const title of ['Chinese vocabulary: HSK 1', 'Organic chemistry: named reactions', 'Data wrangling Rosetta: pandas, dplyr and SQL', 'Machine learning concepts']) {
    await expect(page.getByRole('article', { name: title }).getByRole('button', { name: 'Study this' })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Study this' })).toHaveCount(4);

  const spec = page.getByRole('link', { name: 'the deck format spec' });
  await expect(spec).toHaveAttribute('href', 'https://github.com/chendaniely/flashcards/blob/main/docs/deck-format.md');

  await page.getByRole('button', { name: 'Copy the prompt' }).click();
  await expect(page.getByText('Copied.')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('Turn the vocabulary sheet in this photo into a flashcard deck');
  expect(copied).toContain('#columns:English|Hanzi|Pinyin|Audio');
});

test("S14: Study this opens Practice with only that recipe's deck ticked", async ({ page }) => {
  await page.goto('#/guide');
  await page.getByRole('article', { name: 'Organic chemistry: named reactions' }).getByRole('button', { name: 'Study this' }).click();
  await expect(page).toHaveURL(/#\/study\?deck=/);
  await expect(page.getByRole('checkbox', { name: /^Named reactions/ })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /^HSK 1 · first words/ })).not.toBeChecked();
  await expect(page.getByRole('article', { name: 'Card from Named reactions' })).toBeVisible();
});

test('a drawn reaction and a rendered formula show under the Content Security Policy', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  await page.goto('#/guide');
  await page.getByRole('article', { name: 'Organic chemistry: named reactions' }).getByRole('button', { name: 'Study this' }).click();
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(page.getByRole('img', { name: /^Structure drawn from the SMILES / })).toBeVisible();

  await page.goto('#/guide');
  await page.getByRole('article', { name: 'Machine learning concepts' }).getByRole('button', { name: 'Study this' }).click();
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(page.locator('.card .katex').first()).toBeVisible();
  expect(violations).toEqual([]);
});
