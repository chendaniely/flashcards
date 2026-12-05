import { describe, expect, it } from 'vitest';
import { reasonOf } from './reason';

describe("reasonOf: a refusal's words, the same everywhere (Task 14's review, standards M5)", () => {
  it("gives an error's own message, a DOMException's too, never its name before it", () => {
    expect(reasonOf(new Error('Superseded by a newer version of the app.'))).toBe('Superseded by a newer version of the app.');
    expect(reasonOf(new DOMException('The quota has been exceeded.', 'QuotaExceededError'))).toBe('The quota has been exceeded.');
    expect(reasonOf({ name: 'NotReadableError', message: 'The file could not be read' })).toBe('The file could not be read');
  });

  it('gives anything else as text', () => {
    expect(reasonOf('refused')).toBe('refused');
    expect(reasonOf(null)).toBe('null');
  });
});
