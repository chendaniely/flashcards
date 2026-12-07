// Import (S32): a file previews, then studies on this device only (saving to a repo is Phase 7's).
import { expect, test, type Page } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/universal';

test.use({ serviceWorkers: 'block' });

const CSV = '\uFEFF#separator:Comma\n#deck:HSK sample\n#key:Hanzi\n#columns:English,Hanzi,Pinyin\nhello,你好,nǐ hǎo\nthanks,谢谢,xièxie\ntea,茶,chá\n';

/** Opens Import / Export from the nav and picks a file. */
async function choose(page: Page, name: string, body: string | Buffer, mimeType: string) {
  await page.getByRole('link', { name: 'Import / Export' }).click();
  await page.getByLabel('Choose a file').setInputFiles({ name, mimeType, buffer: Buffer.isBuffer(body) ? body : Buffer.from(body) });
}

test('a CSV previews, then studies on this device only (S32)', async ({ page }) => {
  await page.goto('#/study');
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  const preview = page.getByRole('article', { name: 'Preview of HSK sample' });
  await expect(preview).toContainText('3 cards · sides: English, Hanzi, Pinyin · key: Hanzi');
  await expect(preview.getByRole('cell', { name: '谢谢' })).toBeVisible();
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByRole('link', { name: 'Study it' }).click();
  await expect(page).toHaveURL(/#\/study\?deck=local%3Ahsk-sample\.txt$/);
  await expect(page.getByRole('checkbox', { name: /HSK sample/ })).toBeChecked();
});

test('an .xlsx with a repeated key previews, flagged at its row', async ({ page }) => {
  const blob = await writeXlsxFile([{ sheet: 'cards', data: [['Hanzi', 'English'], ['你好', 'hello'], ['谢谢', 'thanks'], ['你好', 'hi']] }]).toBlob();
  await page.goto('#/study');
  await choose(page, 'dup.xlsx', Buffer.from(await blob.arrayBuffer()), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await expect(page.getByRole('list', { name: 'Import warnings' })).toContainText('Row 4: Card 3 repeats the key "你好" of card 1.');
});

test('a file studied here once asks before Replace, then keeps one copy (R21)', async ({ page }) => {
  await page.goto('#/study');
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByLabel('Choose a file').setInputFiles({ name: 'hsk-sample.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV.replace('tea,茶,chá', 'tea,茶,chá\nmilk,奶,nǎi')) });
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByRole('list', { name: 'Replacing' })).toContainText('HSK sample (this device).');
  await page.getByRole('button', { name: 'Replace on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByRole('link', { name: 'Library' }).click();
  await expect(page.getByText(/· 4 cards · hsk-sample\.txt/)).toHaveCount(1);
});

test("the page's code loads only when the page opens (Y4)", async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await page.goto('#/study');
  await page.waitForLoadState('networkidle');
  expect(scripts.some((url) => /ImportExportPanels-[\w-]+\.js$/.test(url))).toBe(false);
  await page.getByRole('link', { name: 'Import / Export' }).click();
  await expect(page.getByLabel('Choose a file')).toBeVisible();
  expect(scripts.some((url) => /ImportExportPanels-[\w-]+\.js$/.test(url))).toBe(true);
});
