// Pinyin typed with tone numbers ("ni3 hao3") becomes tone marks ("nǐ hǎo").

const MARKS: Record<string, string> = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };

/**
 * Marks one syllable with tone 1 to 4 (0, 5 or none is neutral). The mark goes on a or e if there is
 * one, on the o of "ou", and otherwise on the last vowel.
 */
function markSyllable(syllable: string, tone: number): string {
  const lower = syllable.toLowerCase();
  let index = lower.indexOf('a');
  if (index < 0) index = lower.indexOf('e');
  if (index < 0 && lower.includes('ou')) index = lower.indexOf('o');
  if (index < 0) {
    for (let i = lower.length - 1; i >= 0; i -= 1) {
      if ('iouü'.includes(lower[i])) {
        index = i;
        break;
      }
    }
  }
  if (index < 0 || tone < 1 || tone > 4) return syllable;
  const vowel = syllable[index];
  const marked = MARKS[vowel.toLowerCase()][tone - 1];
  return syllable.slice(0, index) + (vowel === vowel.toLowerCase() ? marked : marked.toUpperCase()) + syllable.slice(index + 1);
}

/** "cha2" → "chá", "Zhong1guo2" → "Zhōngguó", "lv4" and "lu:4" → "lǜ", "xie4xie5" → "xièxie". */
export function pinyinFromNumbers(input: string): string {
  return input.replace(/((?:[a-zA-ZüÜ]|(?<=[uU]):)+)([0-5])/g, (whole, letters: string, digit: string) => {
    const syllable = letters.replace(/u:/g, 'ü').replace(/U:/g, 'Ü').replace(/([lnLN])v/g, '$1ü').replace(/([lnLN])V/g, '$1Ü');
    if (!/[aeiouü]/i.test(syllable)) return whole;
    return markSyllable(syllable, Number(digit));
  });
}
