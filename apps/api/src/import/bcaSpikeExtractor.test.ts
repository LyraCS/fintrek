import { describe, expect, it } from 'vitest';
import { BcaSpikeExtractor } from './bcaSpikeExtractor.js';
import { buildFictionalStatement } from './fixtures/fictionalStatements.js';

const extractor = new BcaSpikeExtractor();

describe('BCA spike extractor (fictional fixtures only)', () => {
  it('parses a one-page statement and reconciles its balance', async () => {
    const data = await buildFictionalStatement('basic');
    const result = await extractor.extract({ data });

    expect(result.period).toEqual({ month: 3, year: 2026 });
    expect(result.rows).toHaveLength(6);
    expect(result.unparsed).toHaveLength(0);
    expect(result.warnings).toHaveLength(0);
    expect(result.rows[0].amount).toBe(75_000n);
    expect(result.rows[0].direction).toBe('DB');
    expect(result.rows[0].needsReview).toBe(true); // TRSF candidate
    expect(result.rows[3].description).toContain('BIAYA ADM');
    expect(result.rows[5].amount).toBe(150_000n);
    expect(result.rows[5].direction).toBe('CR');
  });

  it('keeps a transaction split across a page break with repeated headers', async () => {
    const data = await buildFictionalStatement('page-break');
    const result = await extractor.extract({ data });

    const split = result.rows.find((row) => row.description.includes('Warung Nasi Mawar'));
    expect(split).toBeDefined();
    expect(split?.amount).toBe(18_000n);
    expect(split?.date).toBe('2026-03-06');
    expect(result.rows).toHaveLength(9);
    expect(result.warnings).toHaveLength(0);
  });

  it('rounds non-integer amounts to nearest rupiah and flags failed reconciliation', async () => {
    const data = await buildFictionalStatement('bad-decimal');
    const result = await extractor.extract({ data });

    const rounded = result.rows.find((row) => row.description.includes('BIAYA LAIN'));
    expect(rounded?.amount).toBe(12_501n);
    expect(rounded?.needsReview).toBe(false);
    expect(result.warnings.some((warning) => warning.kind === 'reconciliation')).toBe(true);
  });
});
