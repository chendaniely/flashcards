// @vitest-environment node
// docs/architecture.md stays a map of the code, not a second copy of it (the Phase 2 retro; the Phase 3
// start council's simplicity 3): each line of its Module interfaces is a name and its type with at
// most one clause, and it names every export of the built modules' barrels, which later plans consume.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DOC = readFileSync('docs/architecture.md', 'utf8');
const INTERFACES = DOC.slice(DOC.indexOf('## Module interfaces'));
const LONGEST = 160;
const BARRELS = ['src/format/index.ts', 'src/github/index.ts', 'src/store/index.ts', 'src/progress/index.ts', 'src/render/index.ts', 'src/study/index.ts', 'src/convert/index.ts'];

/** The names a barrel exports: `export { a, b as c, type D } from …` and `export type { E } from …`. */
function exported(path: string): string[] {
  const names: string[] = [];
  for (const [, list = ''] of readFileSync(path, 'utf8').matchAll(/export (?:type )?\{([^}]*)\}/g)) {
    for (const item of list.split(',')) {
      const name = item.trim().replace(/^type /, '').split(/\s+as\s+/).at(-1)?.trim();
      if (name) names.push(name);
    }
  }
  return names;
}

describe('docs/architecture.md', () => {
  it(`keeps each line of its Module interfaces to ${LONGEST} characters: a name, its type and one clause`, () => {
    const long = INTERFACES.split('\n').flatMap((line, i) => (line.length > LONGEST ? [`line ${i + 1} of Module interfaces: ${line.length}`] : []));
    expect(long).toEqual([]);
  });

  it.each(BARRELS)('names every export of %s', (path) => {
    expect(exported(path).filter((name) => !new RegExp(`\\b${name}\\b`).test(INTERFACES))).toEqual([]);
  });
});
