import { describe, expect, it } from 'vitest';
import { mergeLogs, parseLog, writeLog } from './log';
import type { LogEvent } from './types';

const review = (time: string, key: string, grade: 'again' | 'hard' | 'good' | 'easy', direction = 'Hanzi>English'): LogEvent => ({
  time, key, event: 'review', direction, grade,
});

describe('merging two devices\' logs (S22)', () => {
  const shared = [review('2026-12-01T09:00:00.000Z', '你', 'good'), review('2026-12-01T09:01:00.000Z', '好', 'again')];
  const laptop = [...shared, review('2026-12-02T08:00:00.000Z', '你', 'good'), review('2026-12-02T08:00:00.000Z', '好', 'hard')];
  const phone = [...shared, review('2026-12-01T20:00:00.000Z', '好', 'good'), review('2026-12-03T07:00:00.000Z', '你', 'easy')];

  it('is the union, duplicates dropped, in time order', () => {
    const merged = mergeLogs(laptop, phone);
    expect(merged.map((e) => e.time)).toEqual([
      '2026-12-01T09:00:00.000Z',
      '2026-12-01T09:01:00.000Z',
      '2026-12-01T20:00:00.000Z',
      '2026-12-02T08:00:00.000Z',
      '2026-12-02T08:00:00.000Z',
      '2026-12-03T07:00:00.000Z',
    ]);
    expect(merged).toHaveLength(6);
  });

  it('gives the same file whichever device merges', () => {
    expect(writeLog(mergeLogs(laptop, phone))).toBe(writeLog(mergeLogs(phone, laptop)));
  });

  it('keeps two different events at the same moment', () => {
    const merged = mergeLogs([review('2026-12-02T08:00:00.000Z', 'a', 'good')], [review('2026-12-02T08:00:00.000Z', 'b', 'good')]);
    expect(merged.map((e) => e.key)).toEqual(['a', 'b']);
  });

  it('treats a time written without milliseconds as the same moment', () => {
    const fromFile = parseLog('2026-12-01T09:00:00Z\t你\treview\tHanzi>English\tgood\n');
    expect(mergeLogs(fromFile, shared)).toHaveLength(2);
  });

  it('merging a log with itself changes nothing', () => {
    const merged = mergeLogs(laptop, phone);
    expect(mergeLogs(merged, merged)).toEqual(merged);
  });
});
