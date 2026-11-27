import { fingerprintKey, type Fingerprint } from '@fintrack/shared';

/**
 * Count-based matching: if the DB already has N rows with a fingerprint and the
 * statement has M, flag the first min(N, M) rows as duplicates — not all M.
 * The review screen leaves flagged rows unchecked by default.
 */
export function markPossibleDuplicates<T extends Fingerprint>(
  rows: readonly T[],
  existingCounts: Readonly<Record<string, number>>,
): Array<T & { possibleDuplicate: boolean }> {
  const seen: Record<string, number> = {};

  return rows.map((row) => {
    const key = fingerprintKey(row);
    const index = seen[key] ?? 0;
    seen[key] = index + 1;
    return { ...row, possibleDuplicate: index < (existingCounts[key] ?? 0) };
  });
}
