// @vitest-environment node
// The supply-chain check `make add` runs (the Phase 2 end council's security F5), on a fixture
// lockfile diff: package-lock.json before and after read-excel-file comes in, and publish dates from a
// stand-in for the registry. The versions and dates are the fixture's own, not the registry's.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { cutoff, judge, main, newPackages, type Lockfile, type PublishedAt } from './supply-check';

const NOW = new Date('2026-12-04T12:00:00Z');

/** A lockfile entry as npm writes one for a package from the registry. */
const entry = (name: string, version: string, extra: Record<string, unknown> = {}) => ({
  version,
  resolved: `https://registry.npmjs.org/${name}/-/${name.split('/').at(-1)}-${version}.tgz`,
  integrity: `sha512-${name}-${version}`,
  ...extra,
});

const BEFORE: Lockfile = {
  packages: {
    '': { name: 'flashcards', version: '0.1.0' },
    'node_modules/marked': entry('marked', '18.2.1'),
    'node_modules/fflate': entry('fflate', '0.8.2', { dev: true }),
  },
};

// read-excel-file and its four dependencies, each a caret range resolved when it is added; fflate
// moves to a new version; a scoped package nested under read-excel-file; marked unchanged.
const AFTER: Lockfile = {
  packages: {
    ...BEFORE.packages,
    'node_modules/read-excel-file': entry('read-excel-file', '9.3.17'),
    'node_modules/fflate': entry('fflate', '0.8.3'),
    'node_modules/saxen': entry('saxen', '11.1.2'),
    'node_modules/unzipper-esm': entry('unzipper-esm', '0.13.4'),
    'node_modules/worker-f': entry('worker-f', '0.1.12'),
    'node_modules/read-excel-file/node_modules/@scope/helper': entry('@scope/helper', '1.0.0'),
  },
};

const PUBLISHED: Record<string, string> = {
  '@scope/helper@1.0.0': '2025-01-01T00:00:00.000Z',
  'fflate@0.8.3': '2026-10-01T00:00:00.000Z',
  'read-excel-file@9.3.17': '2026-11-13T09:00:00.000Z',
  'saxen@11.1.2': '2026-11-20T12:00:00.000Z', // 14 days before NOW, to the minute
  'unzipper-esm@0.13.4': '2026-09-15T00:00:00.000Z',
  'worker-f@0.1.12': '2026-08-30T00:00:00.000Z',
};
const registry: PublishedAt = (name, version) => PUBLISHED[`${name}@${version}`];

const PASSED = [
  'ok  @scope/helper@1.0.0  published 2025-01-01, 702 days ago',
  'ok  fflate@0.8.3  published 2026-10-01, 64 days ago',
  'ok  read-excel-file@9.3.17  published 2026-11-13, 21 days ago',
  'ok  saxen@11.1.2  published 2026-11-20, 14 days ago',
  'ok  unzipper-esm@0.13.4  published 2026-09-15, 80 days ago',
  'ok  worker-f@0.1.12  published 2026-08-30, 96 days ago',
];

describe('newPackages', () => {
  it('lists every name and version the lockfile gains, nested and scoped ones and new versions included', () => {
    expect(newPackages(BEFORE, AFTER).map((p) => `${p.name}@${p.version}`)).toEqual([
      '@scope/helper@1.0.0',
      'fflate@0.8.3',
      'read-excel-file@9.3.17',
      'saxen@11.1.2',
      'unzipper-esm@0.13.4',
      'worker-f@0.1.12',
    ]);
    expect(newPackages(BEFORE, BEFORE)).toEqual([]);
  });
});

describe('judge', () => {
  it('passes when each new package is 14 days old or more, listing each with its version and age', () => {
    expect(judge(newPackages(BEFORE, AFTER), registry, NOW)).toEqual({ refused: false, lines: PASSED });
  });

  it('refuses a new transitive package published less than 14 days ago', () => {
    const young: PublishedAt = (name, version) => (name === 'saxen' ? '2026-11-20T12:01:00.000Z' : registry(name, version));
    const verdict = judge(newPackages(BEFORE, AFTER), young, NOW);
    expect(verdict.refused).toBe(true);
    expect(verdict.lines.filter((line) => line.startsWith('REFUSED'))).toEqual([
      'REFUSED  saxen@11.1.2  published 2026-11-20, 13 days ago: under 14 days old',
    ]);
  });

  it('refuses a package from another host, one with no integrity hash, and one with no publish date', () => {
    const odd: Lockfile = {
      packages: {
        ...BEFORE.packages,
        'node_modules/a': entry('a', '1.0.0', { resolved: 'https://example.com/a-1.0.0.tgz' }),
        'node_modules/b': { version: '1.0.0', resolved: 'https://registry.npmjs.org/b/-/b-1.0.0.tgz' },
        'node_modules/c': entry('c', '1.0.0'),
      },
    };
    const dates: PublishedAt = (name) => (name === 'c' ? undefined : '2025-01-01T00:00:00.000Z');
    expect(judge(newPackages(BEFORE, odd), dates, NOW)).toEqual({
      refused: true,
      lines: [
        'REFUSED  a@1.0.0  published 2025-01-01, 702 days ago: from https://example.com/a-1.0.0.tgz, not https://registry.npmjs.org/',
        'REFUSED  b@1.0.0  published 2025-01-01, 702 days ago: no integrity hash',
        'REFUSED  c@1.0.0  publish date unknown: the registry gives no publish date',
      ],
    });
  });
});

describe('the command', () => {
  it('reads the two lockfiles, prints the list, and exits 0 on a pass, 1 on a refusal and 2 on a wrong call', () => {
    const dir = mkdtempSync(join(tmpdir(), 'supply-check-'));
    try {
      const before = join(dir, 'before.json');
      const after = join(dir, 'after.json');
      writeFileSync(before, JSON.stringify(BEFORE));
      writeFileSync(after, JSON.stringify(AFTER));
      const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      expect(main([before, after], registry, NOW)).toBe(0);
      expect(log.mock.calls.map(([line]) => line)).toEqual(['supply check: the lockfile gains 6 packages', ...PASSED.map((line) => `  ${line}`)]);
      expect(main([before, before], registry, NOW)).toBe(0);
      expect(log.mock.calls.at(-1)).toEqual(['supply check: the lockfile gains no package']);
      expect(main([before, after], () => '2026-12-01T00:00:00.000Z', NOW)).toBe(1);
      expect(error.mock.calls.at(-1)?.[0]).toMatch(/^supply check: refused\. Nothing was added: /);
      expect(main([before], registry, NOW)).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("gives npm's --before date: 14 days before now", () => {
    expect(cutoff(NOW)).toBe('2026-11-20T12:00:00.000Z');
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect(main(['--cutoff'], registry, NOW)).toBe(0);
    expect(log.mock.calls).toEqual([['2026-11-20T12:00:00.000Z']]);
  });
});
