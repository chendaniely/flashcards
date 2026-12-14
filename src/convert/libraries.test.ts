// @vitest-environment node
// The libraries Phase 3 adds (Task 0b), each through make add's supply check: the .xlsx pair agree on
// a workbook, fflate unzips one, turndown turns HTML into Markdown, and DOMPurify is past
// GHSA-hrxw-jjj6-2g2j (3.5.0 or later), all under Node as Vitest runs them.
import DOMPurify from 'dompurify';
import { unzipSync } from 'fflate';
import readXlsxFile from 'read-excel-file/universal';
import TurndownService from 'turndown';
import writeXlsxFile from 'write-excel-file/universal';
import { describe, expect, it } from 'vitest';

describe("the phase's libraries", () => {
  it('write-excel-file writes a workbook that fflate unzips and read-excel-file reads back', async () => {
    const bytes = await (await writeXlsxFile([{ sheet: 'cards', data: [['Hanzi', 'English'], ['你好', 'hello']] }]).toBlob()).arrayBuffer();
    expect(Object.keys(unzipSync(new Uint8Array(bytes)))).toContain('xl/workbook.xml');
    const sheets = await readXlsxFile(bytes);
    expect(sheets.map((s) => [s.sheet, s.data])).toEqual([['cards', [['Hanzi', 'English'], ['你好', 'hello']]]]);
  });

  it('turndown turns HTML into Markdown', () => {
    expect(new TurndownService().turndown('<b>bold</b>')).toBe('**bold**');
  });

  it('DOMPurify is 3.5.0 or later', () => {
    const [major = 0, minor = 0] = DOMPurify.version.split('.').map(Number);
    expect(major * 1000 + minor).toBeGreaterThanOrEqual(3005);
  });
});
