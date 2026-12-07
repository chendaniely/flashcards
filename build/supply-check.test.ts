// @vitest-environment node
// The supply-chain check `make add` runs (the Phase 2 end council's security F5), on a fixture
// lockfile diff: package-lock.json before and after read-excel-file comes in, and publish dates from a
// stand-in for the registry. The versions and dates are the fixture's own, not the registry's.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { MIN_AGE_DAYS, cutoff, judge, main, newPackages, type Lockfile, type PublishedAt } from './supply-check';

const NOW = new Date('2026-12-04T12:00:00Z');

/** A lockfile entry as npm writes one for a package from the registry. */
const entry = (name: string, version: string, extra: Record<string, unknown> = {}) => ({
  version,
  resolved: `https://registry.npmjs.org/${name}/-/${name.split('/').at(-1)}-${version}.tgz`,
  integrity: `sha512-${name}-${version}`,
  ...extra,
});

const BEFORE: Lockfile = {
  lockfileVersion: 3,
  packages: {
    '': { name: 'flashcards', version: '0.1.0' },
    'node_modules/marked': entry('marked', '18.2.1'),
    'node_modules/fflate': entry('fflate', '0.8.2', { dev: true }),
  },
};

// read-excel-file and its four dependencies, each a caret range resolved when it is added; fflate
// moves to a new version; a scoped package nested under read-excel-file; marked unchanged.
const AFTER: Lockfile = {
  lockfileVersion: 3,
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
      lockfileVersion: 3,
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

const OLD: PublishedAt = () => '2025-01-01T00:00:00.000Z';
const lock = (extra: Lockfile['packages']): Lockfile => ({ lockfileVersion: 3, packages: { ...BEFORE.packages, ...extra } });

describe('what counts as new, and what is refused (fix round 1: S-I1, S-I3, S-M1, A2)', () => {
  it('lists a new nested copy of an existing name@version, and refuses it when it is from another host', () => {
    const after = lock({ 'node_modules/x/node_modules/marked': entry('marked', '18.2.1', { resolved: 'https://example.com/marked-18.2.1.tgz' }) });
    const added = newPackages(BEFORE, after);
    expect(added.map((p) => `${p.name}@${p.version}`)).toEqual(['marked@18.2.1']);
    const verdict = judge(added, OLD, NOW);
    expect(verdict.refused).toBe(true);
    expect(verdict.lines[0]).toContain('from https://example.com/marked-18.2.1.tgz, not https://registry.npmjs.org/');
  });

  it('refuses the same name@version with a changed integrity', () => {
    const after = lock({ 'node_modules/marked': entry('marked', '18.2.1', { integrity: 'sha512-other' }) });
    const verdict = judge(newPackages(BEFORE, after), OLD, NOW);
    expect(verdict.refused).toBe(true);
    expect(verdict.lines[0]).toContain('integrity changed for a version already in the lockfile');
  });

  it('refuses a resolved address on the registry host that is not that version\'s own tarball', () => {
    const after = lock({ 'node_modules/p': entry('p', '1.0.0', { resolved: 'https://registry.npmjs.org/q/-/q-1.0.0.tgz' }) });
    const verdict = judge(newPackages(BEFORE, after), OLD, NOW);
    expect(verdict.refused).toBe(true);
    expect(verdict.lines[0]).toContain("not the registry's tarball for p@1.0.0");
  });

  it('accepts a scoped package at its own tarball address', () => {
    const after = lock({ 'node_modules/@babel/code-frame': entry('@babel/code-frame', '7.0.0') });
    expect(entry('@babel/code-frame', '7.0.0').resolved).toBe('https://registry.npmjs.org/@babel/code-frame/-/code-frame-7.0.0.tgz');
    expect(judge(newPackages(BEFORE, after), OLD, NOW).refused).toBe(false);
  });

  it('refuses a dash-led name before npm is asked, and a version that is not semver', () => {
    const asked = vi.fn(OLD);
    const after = lock({
      'node_modules/--registry=https://example.com/': entry('--registry=https://example.com/', '1.0.0'),
      'node_modules/@-x/y': entry('@-x/y', '1.0.0'),
      'node_modules/@x/-y': entry('@x/-y', '1.0.0'),
      'node_modules/v': entry('v', 'latest'),
    });
    const verdict = judge(newPackages(BEFORE, after), asked, NOW);
    expect(verdict.refused).toBe(true);
    expect(verdict.lines.filter((line) => line.startsWith('REFUSED'))).toHaveLength(4);
    expect(verdict.lines.join('\n')).toContain('not a valid npm package name');
    expect(verdict.lines.join('\n')).toContain('not a semver version');
    expect(asked).not.toHaveBeenCalled();
  });

  it('skips a link and its target, judges an alias as its own name, and ignores the root version', () => {
    const after = lock({
      '': { name: 'flashcards', version: '9.9.9' },
      'node_modules/lib': { resolved: 'packages/lib', link: true },
      'packages/lib': { name: 'lib', version: '1.0.0' },
      'node_modules/foo': entry('bar', '2.0.0', { name: 'bar' }),
    });
    expect(newPackages(BEFORE, after).map((p) => `${p.name}@${p.version}`)).toEqual(['bar@2.0.0']);
    expect(newPackages(BEFORE, lock({ '': { name: 'flashcards', version: '9.9.9' } }))).toEqual([]);
  });
});

describe('the lockfile reader fails closed', () => {
  const run = (before: unknown, after: unknown) => {
    const dir = mkdtempSync(join(tmpdir(), 'supply-check-'));
    try {
      writeFileSync(join(dir, 'b.json'), JSON.stringify(before));
      writeFileSync(join(dir, 'a.json'), JSON.stringify(after));
      vi.spyOn(console, 'log').mockImplementation(() => undefined);
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      return main([join(dir, 'b.json'), join(dir, 'a.json')], OLD, NOW);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('exits 1 for a version-1 lockfile, one without the root entry, and one with packages that is not an object', () => {
    expect(run(BEFORE, { lockfileVersion: 1, dependencies: {} })).toBe(1);
    expect(run(BEFORE, { lockfileVersion: 3, packages: { 'node_modules/a': entry('a', '1.0.0') } })).toBe(1);
    expect(run({ lockfileVersion: 3, packages: null }, AFTER)).toBe(1);
    expect(run(BEFORE, BEFORE)).toBe(0);
  });

  it('exits 1 when a lockfile path does not exist', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(main(['/nonexistent/before.json', '/nonexistent/after.json'], OLD, NOW)).toBe(1);
  });
});

describe("the repo's own lockfile and files", () => {
  const root = (name: string) => fileURLToPath(new URL(`../${name}`, import.meta.url));

  it('compared with itself gains no package', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect(main([root('package-lock.json'), root('package-lock.json')], OLD, NOW)).toBe(0);
    expect(log.mock.calls.at(-1)).toEqual(['supply check: the lockfile gains no package']);
  });

  it('holds only entries that pass the name, version, host and integrity rules', () => {
    const real = JSON.parse(readFileSync(root('package-lock.json'), 'utf8')) as Lockfile;
    const added = newPackages({ lockfileVersion: 3, packages: { '': {} } }, real);
    expect(added.length).toBeGreaterThan(0);
    expect(judge(added, OLD, NOW)).toMatchObject({ refused: false });
  });

  it("keeps Dependabot's npm cooldown at least as long as the check's", () => {
    const text = readFileSync(root('.github/dependabot.yml'), 'utf8');
    const npm = text.slice(text.indexOf('package-ecosystem: npm'));
    expect(Number(/default-days:\s*(\d+)/.exec(npm)?.[1])).toBeGreaterThanOrEqual(MIN_AGE_DAYS);
  });

  it('runs as a command under Node and prints an ISO date, making no request', () => {
    const out = execFileSync(process.execPath, [root('build/supply-check.ts'), '--cutoff'], { encoding: 'utf8' });
    expect(out.trim()).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });
});
