// A deck large enough that write-excel-file hands its zip work to fflate's Web Workers, which start
// from blob: URLs: 6,000 cards make a 735 KB sheet, over fflate's 160 KB threshold. Run against the
// built site, so the real Content Security Policy applies. Import reads the file back with no worker.
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { cspViolations } from './csp-violations';

const CARDS = 6000;

test('a 6,000-card deck goes out to .xlsx and back in under the CSP', async ({ page }) => {
  test.setTimeout(120_000);
  const violations = cspViolations(page);
  let workers = 0;
  page.on('worker', () => (workers += 1));
  const rows = ['English,Hanzi,Pinyin', ...Array.from({ length: CARDS }, (_, i) => `word ${i},字${i},zì ${i}`)];
  await page.goto('#/import-export');
  await page.getByLabel('Choose a file').setInputFiles({ name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) });
  await expect(page.getByRole('article', { name: 'Preview of big' })).toContainText(`${CARDS} cards`);
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: big.')).toBeVisible();

  await page.getByRole('checkbox', { name: /^big/ }).check();
  await page.getByLabel('Format').selectOption('xlsx');
  // A refused worker is reported in the console at once: fail on it rather than at the timeout.
  const refused = page.waitForEvent('console', { predicate: () => violations.length > 0, timeout: 0 }).then(() => {
    throw new Error(`The policy refused something during the export: ${violations[0]}`);
  });
  refused.catch(() => undefined);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  const download = await Promise.race([downloaded, refused]);
  expect(workers, 'the export should have started at least one blob: worker').toBeGreaterThan(0);
  const bytes = await readFile(await download.path());
  expect(bytes.length).toBeGreaterThan(100_000);

  await page.getByLabel('Choose a file').setInputFiles({
    name: 'big.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: bytes,
  });
  await expect(page.getByRole('article', { name: 'Preview of big' })).toContainText(`${CARDS} cards`);
  expect(violations).toEqual([]);
});
