// From the laptop to every device (the Phase 3 start council's goal fit 2): a workbook edited in a
// spreadsheet goes in through Import, and out as the deck file to commit to a deck repo.
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/universal';
import { parseDeck } from '../src/format';

test.use({ serviceWorkers: 'block' });

test('an .xlsx in, a table .txt out for the repo, reading as the same deck', async ({ page }) => {
  const blob = await writeXlsxFile([
    { sheet: 'cards', data: [['English', 'Hanzi', 'Pinyin'], ['hello', '你好', 'nǐ hǎo'], ['tea', '茶', 'chá']] },
    { sheet: 'settings', data: [['setting', 'value'], ['deck', 'HSK sample'], ['key', 'Hanzi']] },
  ]).toBlob();
  await page.goto('#/import-export');
  await page.getByLabel('Choose a file').setInputFiles({
    name: 'hsk-sample.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(await blob.arrayBuffer()),
  });
  await expect(page.getByRole('article', { name: 'Preview of HSK sample' })).toContainText('2 cards');
  await page.getByLabel('Deck file').selectOption('table');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download for your repo' }).click()]);
  expect(download.suggestedFilename()).toBe('hsk-sample.txt');
  const read = parseDeck(await readFile(await download.path(), 'utf8'), 'hsk-sample.txt');
  expect(read.ok && [read.deck.settings.deck, read.deck.settings.key, read.deck.cards.map((c) => c.values.Hanzi)]).toEqual(['HSK sample', ['Hanzi'], ['你好', '茶']]);
  await expect(page.getByRole('status').filter({ hasText: 'Downloaded hsk-sample.txt.' })).toContainText('Commit it to your deck repo');
});
