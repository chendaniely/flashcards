// Export (S29, S30, S31 in the browser): a deck on this device out to CSV, Anki text and .xlsx,
// and the .xlsx back in through Import.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const CSV = '#separator:Comma\n#deck:HSK sample\n#key:Hanzi\n#columns:English,Hanzi,Pinyin\nhello,你好,nǐ hǎo\nthanks,谢谢,xièxie\ntea,茶,chá\n';

async function importSample(page: Page) {
  await page.goto('#/import-export');
  await page.getByLabel('Choose a file').setInputFiles({ name: 'hsk-sample.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByRole('checkbox', { name: /^HSK sample/ }).check();
}

async function exportAs(page: Page, format: string): Promise<{ name: string; bytes: Buffer }> {
  await page.getByLabel('Format').selectOption(format);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export' }).click()]);
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

test('CSV and TSV downloads start with the UTF-8 mark (S29)', async ({ page }) => {
  await importSample(page);
  const csv = await exportAs(page, 'csv');
  expect(csv.name).toBe('hsk-sample.csv');
  expect([...csv.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(csv.bytes.toString('utf8')).toContain('#deck:HSK sample');
  const tsv = await exportAs(page, 'tsv');
  expect([...tsv.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
});

test('blocks and Anki text download with their own layouts (S30, S31)', async ({ page }) => {
  await importSample(page);
  const blocks = await exportAs(page, 'blocks');
  expect(blocks.name).toBe('hsk-sample.md');
  expect(blocks.bytes.toString('utf8')).toMatch(/^---\n/);
  await expect(page.locator('#export-hint')).toHaveText('');
  const anki = await exportAs(page, 'anki-text');
  expect(anki.name).toBe('hsk-sample.anki.txt');
  expect(anki.bytes.toString('utf8')).toMatch(/^#separator:tab\n#html:true\n#deck:HSK sample\n/);
  await expect(page.locator('#export-hint')).toContainText('File › Import');
});

test('an .xlsx download imports back as the same cards (S29)', async ({ page }) => {
  await importSample(page);
  const xlsx = await exportAs(page, 'xlsx');
  expect(xlsx.name).toBe('hsk-sample.xlsx');
  await page.getByLabel('Choose a file').setInputFiles({
    name: xlsx.name,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: xlsx.bytes,
  });
  const preview = page.getByRole('article', { name: 'Preview of HSK sample' });
  await expect(preview).toContainText('3 cards · sides: English, Hanzi, Pinyin · key: Hanzi');
  await expect(preview.getByRole('cell', { name: 'xièxie' })).toBeVisible();
});
