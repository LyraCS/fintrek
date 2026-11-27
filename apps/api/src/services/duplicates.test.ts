import { describe, expect, it } from 'vitest';
import { normalizeDescription } from '@fintrack/shared';
import { markPossibleDuplicates } from './duplicates.js';

const row = (description: string) => ({
  accountId: 'acc-1',
  date: '2026-11-02',
  amount: 25_000n,
  normalizedDescription: normalizeDescription(description),
});

describe('count-based duplicate flagging', () => {
  it('leaves two identical legitimate rows alone when the DB has none', () => {
    const result = markPossibleDuplicates([row('Kopi Awan'), row('Kopi Awan')], {});
    expect(result.map((item) => item.possibleDuplicate)).toEqual([false, false]);
  });

  it('flags only one row when the DB has one identical row and the file has two', () => {
    const items = [row('Kopi Awan'), row('Kopi Awan')];
    const key = `${items[0].accountId}|${items[0].date}|${items[0].amount}|${items[0].normalizedDescription}`;
    const result = markPossibleDuplicates(items, { [key]: 1 });
    expect(result.map((item) => item.possibleDuplicate)).toEqual([true, false]);
  });

  it('flags all rows when the DB already has more than the file contains', () => {
    const items = [row('Kopi Awan')];
    const key = `${items[0].accountId}|${items[0].date}|${items[0].amount}|${items[0].normalizedDescription}`;
    expect(markPossibleDuplicates(items, { [key]: 3 })[0].possibleDuplicate).toBe(true);
  });
});
