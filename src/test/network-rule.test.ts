// @vitest-environment node
// S20: ESLint refuses network calls outside src/github/, so "one network module" is checked, not
// only promised.
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.ruleId ?? '');
}

describe('the network rule', () => {
  it('refuses fetch, XMLHttpRequest, WebSocket, EventSource and sendBeacon outside src/github/', async () => {
    const code = [
      "fetch('https://example.org');",
      'new XMLHttpRequest();',
      "new WebSocket('wss://example.org');",
      "new EventSource('https://example.org');",
      "navigator.sendBeacon('https://example.org');",
      "window.fetch('https://example.org');",
      'export {};',
    ].join('\n');
    expect(await ruleIds(code, 'src/ui/sneaky.ts')).toEqual([
      'no-restricted-globals',
      'no-restricted-globals',
      'no-restricted-globals',
      'no-restricted-globals',
      'no-restricted-properties',
      'no-restricted-properties',
    ]);
  });

  it('allows them in src/github/', async () => {
    expect(await ruleIds("export const go = () => fetch('https://api.github.com');\n", 'src/github/client.ts')).toEqual([]);
  });
});
