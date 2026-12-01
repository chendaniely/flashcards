import { describe, expect, it } from 'vitest';
import { readBlocks } from './blocks';

const REACTIONS = [
  '---',
  'deck: Named reactions',
  'sides: [Name, Conditions, Steps, Reaction]',
  'key: Name',
  '---',
  'Name: Fischer esterification',
  '',
  'Conditions: Carboxylic acid and alcohol, catalytic H₂SO₄, heat.',
  'Note: reversible; excess alcohol pushes it forward.',
  '',
  'Steps:',
  '1. Protonate the carbonyl oxygen.',
  '2. The alcohol attacks the carbonyl carbon.',
  '',
  'Reaction: smiles:CC(=O)O.OCC>>CC(=O)OCC.O',
  '',
  '---',
  'Name: SN2 substitution',
  '',
  'Steps:',
  '```text',
  'Name: not a side inside a code block',
  '---',
  '```',
  '',
  '---',
].join('\n');

function read(text: string, fileName = 'reactions.md') {
  const result = readBlocks(text, fileName);
  if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('\n'));
  return result;
}

describe('readBlocks', () => {
  it('S02: reads the front matter settings', () => {
    const { deck } = read(REACTIONS);
    expect(deck.format).toBe('blocks');
    expect(deck.settings).toEqual({
      deck: 'Named reactions',
      sides: ['Name', 'Conditions', 'Steps', 'Reaction'],
      key: ['Name'],
      directions: [{ prompt: 'Name', reveal: ['Conditions', 'Steps', 'Reaction'] }],
    });
  });

  it('S02: splits sides only at declared side names; a multi-line side keeps its lines', () => {
    const { deck, lines } = read(REACTIONS);
    expect(deck.cards).toHaveLength(2);
    expect(deck.cards[0].values).toEqual({
      Name: 'Fischer esterification',
      Conditions: 'Carboxylic acid and alcohol, catalytic H₂SO₄, heat.\nNote: reversible; excess alcohol pushes it forward.',
      Steps: '1. Protonate the carbonyl oxygen.\n2. The alcohol attacks the carbonyl carbon.',
      Reaction: 'smiles:CC(=O)O.OCC>>CC(=O)OCC.O',
    });
    expect(lines.cards).toEqual([6, 18]);
  });

  it('S02: a side name or --- inside a fenced code block belongs to the value', () => {
    const { deck } = read(REACTIONS);
    expect(deck.cards[1].values).toEqual({
      Name: 'SN2 substitution',
      Conditions: '',
      Steps: '```text\nName: not a side inside a code block\n---\n```',
      Reaction: '',
    });
  });

  it('S58: the tags setting names a side whose words become the card\'s tags', () => {
    const { deck } = read(['---', 'sides: [Term, Formula, Tags]', 'tags: Tags', '---', 'Term: sigmoid', '', 'Formula: $\\sigma(z) = 1/(1+e^{-z})$', '', 'Tags: ml activation', '', '---', ''].join('\n'), 'ml.md');
    expect(deck.settings.deck).toBe('ml');
    expect(deck.settings.tags).toBe('Tags');
    expect(deck.settings.key).toEqual(['Term']);
    expect(deck.settings.directions).toEqual([{ prompt: 'Term', reveal: ['Formula'] }]);
    expect(deck.cards).toEqual([{ values: { Term: 'sigmoid', Formula: '$\\sigma(z) = 1/(1+e^{-z})$' }, tags: ['ml', 'activation'] }]);
  });

  it('reads a file saved with Windows line endings and a byte-order mark the same way', () => {
    const windows = read('\uFEFF' + REACTIONS.replace(/\n/g, '\r\n'));
    expect(windows.deck).toEqual(read(REACTIONS).deck);
  });

  it('R6: a value line written with a leading backslash reads as the text after it', () => {
    const { deck } = read(['---', 'sides: [Name, Steps]', '---', 'Name: Escapes', '', 'Steps:', 'First line', '\\Name: not a side', '\\---', '\\\\Steps: one backslash kept', '\\plain', '', '---', ''].join('\n'));
    expect(deck.cards[0].values.Steps).toBe('First line\nName: not a side\n---\n\\Steps: one backslash kept\n\\plain');
  });

  it('R6: more backslashes lose exactly one, and an escape-looking line inside a fence is left as written', () => {
    const { deck } = read(['---', 'sides: [Name, Steps]', '---', 'Name: Escapes', '', 'Steps:', '\\\\---', '\\\\\\Name: three', '```', '\\Name: kept', '\\---', '```', '', '---', ''].join('\n'));
    expect(deck.cards[0].values.Steps).toBe('\\---\n\\\\Name: three\n```\n\\Name: kept\n\\---\n```');
  });

  it('a fence opened on a side\'s first line keeps a later side name and --- in the value', () => {
    const { deck } = read(['---', 'sides: [Name, Code]', '---', 'Name: Fence', '', 'Code: ```py', 'Name: inside', '---', '```', '', '---', ''].join('\n'));
    expect(deck.cards).toHaveLength(1);
    expect(deck.cards[0].values.Code).toBe('```py\nName: inside\n---\n```');
  });

  it('reports a code fence that never closes, with its opening line', () => {
    expect(readBlocks(['---', 'sides: [A, B]', '---', 'A: 1', '', 'B:', '```', 'text', '---', 'A: 2', ''].join('\n'), 'x.md')).toEqual({
      ok: false,
      errors: [{ line: 7, message: 'A code fence opened on line 7 never closes.' }],
    });
  });

  it('G1: reads a key of several sides, as a list or a comma-joined string', () => {
    const list = read(['---', 'sides: [English, Hanzi, Pinyin]', 'key: [Hanzi, Pinyin]', '---', 'English: OK', '', 'Hanzi: 行', '', 'Pinyin: xíng', ''].join('\n'));
    const joined = read(['---', 'sides: [English, Hanzi, Pinyin]', 'key: Hanzi,Pinyin', '---', 'English: OK', ''].join('\n'));
    expect(list.deck.settings.key).toEqual(['Hanzi', 'Pinyin']);
    expect(joined.deck.settings.key).toEqual(['Hanzi', 'Pinyin']);
  });

  it('reads directions as a YAML list or one ;-joined string', () => {
    const list = read(['---', 'sides: [A, B]', 'directions:', '  - A>B', '  - B>A', '---', 'A: 1', '', 'B: 2', ''].join('\n'));
    const joined = read(['---', 'sides: [A, B]', 'directions: A>B; B>A', '---', 'A: 1', '', 'B: 2', ''].join('\n'));
    expect(list.deck.settings.directions).toEqual([
      { prompt: 'A', reveal: ['B'] },
      { prompt: 'B', reveal: ['A'] },
    ]);
    expect(joined.deck.settings.directions).toEqual(list.deck.settings.directions);
    expect(list.lines.settings.directions).toBe(3);
  });

  it('reports a file without front matter, and text outside any side, with the line', () => {
    expect(readBlocks('# Decks\n\nThis folder holds decks.\n', 'README.md')).toEqual({
      ok: false,
      errors: [{ line: 1, message: 'No front matter: a block deck starts with a line of ---, its settings, then another ---.' }],
    });
    expect(readBlocks('---\nsides: [A, B]\n---\nA: 1\n---\nstray text\n', 'x.md')).toEqual({
      ok: false,
      errors: [{ line: 6, message: 'Line 6 is outside any side; start a side with one of: A, B.' }],
    });
  });

  it('reports a side given twice in one card, and front matter with no sides', () => {
    expect(readBlocks('---\nsides: [A, B]\n---\nA: 1\n\nA: 2\n', 'x.md')).toEqual({
      ok: false,
      errors: [{ line: 6, message: 'Line 6: A appears twice in one card; end the card with --- first.' }],
    });
    expect(readBlocks('---\ndeck: Empty\n---\n', 'x.md')).toEqual({
      ok: false,
      errors: [{ line: 1, message: 'No side names: add sides: [Side, Side] to the front matter.' }],
    });
  });
});
