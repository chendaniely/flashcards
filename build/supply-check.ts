// The supply-chain check `make add` runs on the lockfile it changes (the Phase 2 end council's
// security F5). A package pinned exactly can still bring in others by caret range, each resolved to
// the newest version when it is added, so a version published the day before could come in unseen.
// This lists every name and version the lockfile gains, with its publish date, and refuses the change
// when one was published less than MIN_AGE_DAYS ago, comes from a host other than the npm registry,
// has no integrity hash, or has no publish date the registry gives (failing closed). It adds a guard
// and removes none. npm makes the registry request (`npm view`); this file makes none.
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

/** The part of package-lock.json (lockfile version 3) the check reads. */
export interface Lockfile {
  packages?: Record<string, LockEntry>;
}

export interface NewPackage {
  name: string;
  version: string;
  resolved: string;
  integrity: string;
}

/** When the registry says a version was published (ISO 8601), or undefined when it doesn't say. */
export type PublishedAt = (name: string, version: string) => string | undefined;

/** The package a lockfile path holds: "node_modules/a/node_modules/@s/b" → "@s/b"; an alias's own name. */
function packageName(path: string, entry: LockEntry): string {
  const marker = 'node_modules/';
  return entry.name ?? path.slice(path.lastIndexOf(marker) + marker.length);
}

/** Every name@version in `after` that `before` doesn't hold: new packages, and new versions of old ones. */
export function newPackages(before: Lockfile, after: Lockfile): NewPackage[] {
  const id = (path: string, entry: LockEntry) => `${packageName(path, entry)}@${entry.version ?? ''}`;
  const had = new Set(Object.entries(before.packages ?? {}).map(([path, entry]) => id(path, entry)));
  const found = new Map<string, NewPackage>();
  for (const [path, entry] of Object.entries(after.packages ?? {})) {
    if (path === '' || entry.link === true || had.has(id(path, entry))) continue;
    found.set(id(path, entry), { name: packageName(path, entry), version: entry.version ?? '', resolved: entry.resolved ?? '', integrity: entry.integrity ?? '' });
  }
  return [...found.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, added]) => added);
}

/** One line per new package, "ok" or "REFUSED" with the reasons; refused when any line is. */
export function judge(added: NewPackage[], publishedAt: PublishedAt, now: Date): { refused: boolean; lines: string[] } {
  let refused = false;
  const lines = added.map((p) => {
    const why: string[] = [];
    if (!p.resolved.startsWith(REGISTRY)) why.push(`from ${p.resolved || 'no address'}, not ${REGISTRY}`);
    if (p.integrity === '') why.push('no integrity hash');
    const time = Date.parse(publishedAt(p.name, p.version) ?? '');
    let when = 'publish date unknown';
    if (Number.isNaN(time)) why.push('the registry gives no publish date');
    else {
      const age = now.getTime() - time;
      when = `published ${new Date(time).toISOString().slice(0, 10)}, ${Math.floor(age / DAY_MS)} days ago`;
      if (age < MIN_AGE_DAYS * DAY_MS) why.push(`under ${MIN_AGE_DAYS} days old`);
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
    const times = JSON.parse(execFileSync('npm', ['view', `${name}@${version}`, 'time', '--json'], { encoding: 'utf8' })) as Record<string, string>;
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
  const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Lockfile;
  const added = newPackages(read(beforePath), read(afterPath));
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
const entry = process.argv[1];
if (entry !== undefined && realpathSync(entry) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
