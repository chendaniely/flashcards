// S15: every example in docs/deck-format.md that names a file is a deck example, and the doc says
// what each should give: `cards=N`, `key=…` and `sides=…` for a deck, `flagged-line=N` for a deck
// with a flagged card, `error-line=N` for a deck the checks refuse.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Example {
  file: string;
  text: string;
  cards?: number;
  key?: string[];
  sides?: string[];
  flaggedLine?: number;
  errorLine?: number;
}

/** The fenced blocks whose info string names a file, e.g. ```text file=hsk1.txt cards=2 key=Hanzi */
function examples(markdown: string): Example[] {
  const found: Example[] = [];
  const lines = markdown.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const open = /^(`{3,}|~{3,})\S*\s+(.*\bfile=.*)$/.exec(lines[index]);
    if (!open) continue;
    const info: Record<string, string> = Object.fromEntries(open[2].split(/\s+/).map((pair) => pair.split('=')));
    const end = lines.findIndex((line, at) => at > index && line.trimEnd() === open[1]);
    found.push({
      file: info.file,
      text: lines.slice(index + 1, end).join('\n') + '\n',
      ...(info.cards !== undefined ? { cards: Number(info.cards) } : {}),
      ...(info.key !== undefined ? { key: info.key.split(',') } : {}),
      ...(info.sides !== undefined ? { sides: info.sides.split(',') } : {}),
      ...(info['flagged-line'] !== undefined ? { flaggedLine: Number(info['flagged-line']) } : {}),
      ...(info['error-line'] !== undefined ? { errorLine: Number(info['error-line']) } : {}),
    });
    index = end;
  }
  return found;
}

// Vitest runs from the repo's root folder (make test).
const doc = readFileSync('docs/deck-format.md', 'utf8');
const all = examples(doc);

describe('S15: the examples in docs/deck-format.md', () => {
  it('states its version', () => {
    expect(doc).toMatch(/^\*\*Version 1\*\* \(2026-11-30\)/m);
  });

  it('has examples of both formats, plain spreadsheets, escapes, a flagged deck and refused ones', () => {
    expect(all.map((example) => example.file)).toEqual([
      'hsk1.txt',
      'quoted.txt',
      'statistics.csv',
      'animals.tsv',
      'named-reactions.md',
      'escapes.md',
      'rosetta.md',
      'duplicate-key.txt',
      'shared-prompt.txt',
      'README.md',
    ]);
  });

  it.each(all.map((example) => [example.file, example] as const))('%s says what it should give', (_file, example) => {
    if (example.errorLine === undefined) {
      expect(example.cards).toBeDefined();
      expect(example.key).toBeDefined();
      expect(example.sides).toBeDefined();
    }
    expect(example.text.trim().length).toBeGreaterThan(0);
  });
});
