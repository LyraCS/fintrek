import { describe, expect, it } from 'vitest';
import { summarizeStatementBuffer } from './aggregateSummary.js';
import { buildFictionalStatement } from './fixtures/fictionalStatements.js';

describe('aggregate statement summary', () => {
  it('returns aggregate counts and never leaks row contents on basic fixture', async () => {
    const summary = await summarizeStatementBuffer(await buildFictionalStatement('basic'));

    expect(summary).toEqual({
      periodFound: true,
      openingBalanceFound: true,
      closingBalanceFound: true,
      rowsParsed: 6,
      needsAttentionCount: 0,
      needsReviewCount: 2,
      unparsedLineCount: 0,
      parseWarningCount: 0,
      reconciliationWarningCount: 0,
      reconciliation: 'PASS',
      schemaValid: true,
      schemaIssueCodes: [],
    });

    const serialized = JSON.stringify(summary);
    for (const forbidden of ['DEWI', '4471209981', 'Kedai Kopi', 'Toko Buku', '75000', '2450000', '2026-03']) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it('reports reconciliation failure on bad-decimal fixture after rounding sen', async () => {
    const summary = await summarizeStatementBuffer(await buildFictionalStatement('bad-decimal'));

    expect(summary.rowsParsed).toBe(7);
    expect(summary.needsAttentionCount).toBe(0);
    expect(summary.reconciliation).toBe('FAIL');
    expect(summary.reconciliationWarningCount).toBeGreaterThan(0);
    expect(summary.schemaValid).toBe(true);
  });
});
