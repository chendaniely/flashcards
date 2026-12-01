// ESLint's flat config: the recommended JavaScript and TypeScript rules, React's hook rules, and
// the network rule: only src/github/ may make a request (AGENTS.md; council S20).
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const NETWORK_GLOBALS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'];
const NETWORK = 'Only src/github/ makes network requests (AGENTS.md).';

export default defineConfig([
  globalIgnores(['dist', 'node_modules', 'playwright-report', 'test-results', 'dev-dist']),
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    files: ['**/*.{ts,tsx,js}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['src/**/*.{ts,tsx,js}'],
    ignores: ['src/github/**', 'src/test/**', 'src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', ...NETWORK_GLOBALS.map((name) => ({ name, message: NETWORK }))],
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis', 'self'].flatMap((object) =>
          NETWORK_GLOBALS.map((property) => ({ object, property, message: NETWORK })),
        ),
      ],
      // Any `.sendBeacon`, so `navigator.sendBeacon` and `window.navigator.sendBeacon` both fire.
      'no-restricted-syntax': ['error', { selector: "MemberExpression[property.name='sendBeacon']", message: NETWORK }],
    },
  },
]);
