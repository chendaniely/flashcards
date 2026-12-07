// The supply-chain check `make add` runs on the lockfile it changes (the Phase 2 end council's
// security F5). A package pinned exactly can still bring in others by caret range, each resolved to
// the newest version when it is added, so a version published the day before could come in unseen.
// This reads each lockfile strictly (version 2 or 3, with a "packages" table and its root entry) and
// lists every entry the lockfile gains or changes, with its publish date: a new name, version or
// nested copy, or a changed address or hash. It refuses the change when one isn't a valid npm name or
// a semver version, isn't the npm registry's own tarball for that version, has no integrity hash or a
// hash that changed for a version already there, was published less than MIN_AGE_DAYS ago, or has no
// publish date the registry gives (failing closed). It adds a guard and removes none. npm makes the
// registry request (`npm view`); this file makes none.
//   node build/supply-check.ts <lockfile before> <lockfile after>   the list; exit 1 refuses
//   node build/supply-check.ts --cutoff                             npm's --before date
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MIN_AGE_DAYS = 14;
export const REGISTRY = 'https://registry.npmjs.org/';
const DAY_MS = 86_400_000;

interface LockEntry {
  name?: string;
  version?: string;
  resolved?: string;
  integrity?: string;
  link?: boolean;
}

/** The part of package-lock.json (lockfile version 2 or 3) the check reads. */
export interface Lockfile {
  lockfileVersion?: number;
  packages: Record<string, LockEntry>;
}

export interface NewPackage {
  name: string;
  version: string;
  resolved: string;
  integrity: string;
  /** The before lockfile holds this name@version with a different integrity. */
  swapped: boolean;
}

/** When the registry says a version was published (ISO 8601), or undefined when it doesn't say. */
export type PublishedAt = (name: string, version: string) => string | undefined;

const NPM_NAME = /^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/;
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;

/** An npm package name that can't be read as an option: no part of it (scope or name) starts with a dash. */
function validName(name: string): boolean {
  return NPM_NAME.test(name) && !name.split('/').some((part) => part.replace(/^@/, '').startsWith('-'));
}

/** Reads a lockfile, throwing (so the command exits 1) unless it is version 2 or 3 with a root entry. */
export function readLockfile(path: string): Lockfile {
  const lock = JSON.parse(readFileSync(path, 'utf8')) as Partial<Lockfile> | null;
  const packages = lock?.packages;
  if ((lock?.lockfileVersion !== 2 && lock?.lockfileVersion !== 3) || typeof packages !== 'object' || packages === null || !('' in packages)) {
    throw new Error(`${path} is not a lockfile of version 2 or 3 with a "packages" table holding the root entry`);
  }
  return lock as Lockfile;
}

/** The package a lockfile path holds: "node_modules/a/node_modules/@s/b" → "@s/b"; an alias's own name. */
function packageName(path: string, entry: LockEntry): string {
  const marker = 'node_modules/';
  return entry.name ?? path.slice(path.lastIndexOf(marker) + marker.length);
}

/**
 * Every entry of `after` that `before` doesn't hold with the same name, version, address and
 * integrity: new packages, new versions, new nested copies, and changed addresses or hashes.
 * The root, links and the sources a link points to (paths outside node_modules) are skipped.
 */
export function newPackages(before: Lockfile, after: Lockfile): NewPackage[] {
  const key = (name: string, version: string, resolved: string, integrity: string) => JSON.stringify([name, version, resolved, integrity]);
  const had = new Set<string>();
  const integrities = new Map<string, Set<string>>();
  for (const [path, entry] of Object.entries(before.packages)) {
    if (path === '' || entry.link === true || !path.includes('node_modules/')) continue;
    const name = packageName(path, entry);
    const version = entry.version ?? '';
    had.add(key(name, version, entry.resolved ?? '', entry.integrity ?? ''));
    const seen = integrities.get(`${name}@${version}`) ?? new Set<string>();
    seen.add(entry.integrity ?? '');
    integrities.set(`${name}@${version}`, seen);
  }
  const found = new Map<string, NewPackage>();
  for (const [path, entry] of Object.entries(after.packages)) {
    if (path === '' || entry.link === true || !path.includes('node_modules/')) continue;
    const name = packageName(path, entry);
    const [version, resolved, integrity] = [entry.version ?? '', entry.resolved ?? '', entry.integrity ?? ''];
    const id = key(name, version, resolved, integrity);
    if (had.has(id)) continue;
    const prior = integrities.get(`${name}@${version}`);
    found.set(`${name}@${version}|${id}`, { name, version, resolved, integrity, swapped: prior !== undefined && !prior.has(integrity) });
  }
  return [...found.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, added]) => added);
}

/** The address npm's registry serves name@version's tarball from. */
function tarballAddress(name: string, version: string): string {
  return `${REGISTRY}${name}/-/${name.split('/').at(-1)}-${version}.tgz`;
}

/** One line per new package, "ok" or "REFUSED" with the reasons; refused when any line is. */
export function judge(added: NewPackage[], publishedAt: PublishedAt, now: Date): { refused: boolean; lines: string[] } {
  let refused = false;
  const lines = added.map((p) => {
    const why: string[] = [];
    const nameOk = validName(p.name);
    const versionOk = SEMVER.test(p.version);
    if (!nameOk) why.push('not a valid npm package name');
    if (!versionOk) why.push('not a semver version');
    if (!p.resolved.startsWith(REGISTRY)) why.push(`from ${p.resolved || 'no address'}, not ${REGISTRY}`);
    else if (nameOk && versionOk && p.resolved !== tarballAddress(p.name, p.version)) why.push(`not the registry's tarball for ${p.name}@${p.version}`);
    if (p.integrity === '') why.push('no integrity hash');
    if (p.swapped) why.push('integrity changed for a version already in the lockfile');
    let when = 'publish date not looked up';
    if (nameOk && versionOk) {
      const time = Date.parse(publishedAt(p.name, p.version) ?? '');
      when = 'publish date unknown';
      if (Number.isNaN(time)) why.push('the registry gives no publish date');
      else {
        const age = now.getTime() - time;
        when = `published ${new Date(time).toISOString().slice(0, 10)}, ${Math.floor(age / DAY_MS)} days ago`;
        if (age < MIN_AGE_DAYS * DAY_MS) why.push(`under ${MIN_AGE_DAYS} days old`);
      }
    }
    if (why.length > 0) refused = true;
    return why.length > 0 ? `REFUSED  ${p.name}@${p.version}  ${when}: ${why.join('; ')}` : `ok  ${p.name}@${p.version}  ${when}`;
  });
  return { refused, lines };
}

/** npm's --before date for `make add`: MIN_AGE_DAYS before now, so ranges resolve to versions that old. */
export function cutoff(now: Date): string {
  return new Date(now.getTime() - MIN_AGE_DAYS * DAY_MS).toISOString();
}

/** The registry's publish time for name@version, asked through npm; undefined when npm can't say. */
function npmPublishedAt(name: string, version: string): string | undefined {
  try {
    const times = JSON.parse(execFileSync('npm', ['view', '--json', '--', `${name}@${version}`, 'time'], { encoding: 'utf8' })) as Record<string, string>;
    return times[version];
  } catch {
    return undefined;
  }
}

/** The command: its exit code. */
export function main(args: string[], publishedAt: PublishedAt = npmPublishedAt, now = new Date()): number {
  if (args.length === 1 && args[0] === '--cutoff') {
    console.log(cutoff(now));
    return 0;
  }
  const [beforePath, afterPath] = args;
  if (args.length !== 2 || beforePath === undefined || afterPath === undefined) {
    console.error('usage: node build/supply-check.ts <lockfile before> <lockfile after> | --cutoff');
    return 2;
  }
  let added: NewPackage[];
  try {
    added = newPackages(readLockfile(beforePath), readLockfile(afterPath));
  } catch (error) {
    console.error(`supply check: refused. ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
  if (added.length === 0) {
    console.log('supply check: the lockfile gains no package');
    return 0;
  }
  const { refused, lines } = judge(added, publishedAt, now);
  console.log(`supply check: the lockfile gains ${added.length} package${added.length === 1 ? '' : 's'}`);
  for (const line of lines) console.log(`  ${line}`);
  if (refused) console.error('supply check: refused. Nothing was added: each REFUSED line above says why.');
  return refused ? 1 : 0;
}

// Run as a command (node build/supply-check.ts …), never when a test imports it.
const invokedAs = process.argv[1];
if (invokedAs !== undefined && realpathSync(invokedAs) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
