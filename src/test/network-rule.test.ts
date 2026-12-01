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
      'no-restricted-syntax',
      'no-restricted-properties',
    ]);
  });

  it.each(['window', 'globalThis', 'self'])('refuses every request API through %s.', async (object) => {
    const code = [
      `${object}.fetch('https://example.org');`,
      `new ${object}.XMLHttpRequest();`,
      `new ${object}.WebSocket('wss://example.org');`,
      `new ${object}.EventSource('https://example.org');`,
    ].join('\n');
    expect(await ruleIds(code, 'src/ui/sneaky.ts')).toEqual(Array(4).fill('no-restricted-properties'));
  });

  it('refuses sendBeacon through window.navigator', async () => {
    const code = "window.navigator.sendBeacon('https://example.org');\nexport {};\n";
    expect(await ruleIds(code, 'src/ui/sneaky.ts')).toEqual(['no-restricted-syntax']);
  });

  it('refuses them in a .js file under src/', async () => {
    expect(await ruleIds("fetch('https://example.org');\nexport {};\n", 'src/ui/sneaky.js')).toEqual(['no-restricted-globals']);
  });

  it('allows them in src/github/', async () => {
    expect(await ruleIds("export const go = () => fetch('https://api.github.com');\n", 'src/github/client.ts')).toEqual([]);
  });
});
