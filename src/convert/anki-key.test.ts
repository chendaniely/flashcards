// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { chooseAnkiKey } from './anki-key';

const notes = (rows: [string, string][]) => rows.map(([Front, Back]) => ({ Front, Back }));

describe('chooseAnkiKey', () => {
  it('keys on the sort field when every note fills it in differently', () => {
    expect(chooseAnkiKey(['Front', 'Back'], notes([['a', 'x'], ['b', 'x']]), 0, [])).toEqual({ key: ['Front'] });
    expect(chooseAnkiKey(['Front', 'Back'], notes([['a', 'x'], ['b', 'y']]), 1, [])).toEqual({ key: ['Back'] });
  });

  it('counts two values that differ only in white space as the same, as a card key does (S-M5)', () => {
    expect(chooseAnkiKey(['Front', 'Back'], [{ Front: 'a', Back: 'x' }, { Front: 'a ', Back: 'y' }], 0, [])).toEqual({ key: ['Back'] });
  });

  it('keys homographs on the next field that is filled in and different (G2)', () => {
    expect(chooseAnkiKey(['Front', 'Back'], notes([['行', 'xíng'], ['行', 'háng']]), 0, [])).toEqual({ key: ['Back'] });
  });

  it("adds an Anki ID side from the GUIDs when no field will do, with a warning", () => {
    expect(chooseAnkiKey(['Front', 'Back'], notes([['行', 'x'], ['行', 'x']]), 0, ['g1', 'g2'])).toEqual({
      key: ['Anki ID'],
      added: { side: 'Anki ID', values: ['g1', 'g2'] },
      warning: { line: 0, message: "No field is filled in and different on every note, so the key is a new side, Anki ID, holding each note's Anki ID." },
    });
  });

  it('numbers the notes when there are no GUIDs, and avoids a field already named Anki ID', () => {
    const choice = chooseAnkiKey(['Anki ID', 'Back'], [{ 'Anki ID': '', Back: 'x' }, { 'Anki ID': '', Back: 'x' }], 0, []);
    expect(choice.key).toEqual(['Anki ID 2']);
    expect(choice.added?.values).toEqual(['1', '2']);
    expect(choice.warning?.message).toContain("holding each note's number in the file.");
  });
});
