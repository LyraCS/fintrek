import { parsedImportSchema } from '@fintrack/shared';
import { BcaSpikeExtractor } from './bcaSpikeExtractor.js';

const DUMMY_ACCOUNT_ID = '00000000-0000-4000-8000-000000000000';

export type AggregateImportSummary = {
  periodFound: boolean;
  openingBalanceFound: boolean;
  closingBalanceFound: boolean;
  rowsParsed: number;
  needsAttentionCount: number;
  needsReviewCount: number;
  unparsedLineCount: number;
  parseWarningCount: number;
  reconciliationWarningCount: number;
  reconciliation: 'PASS' | 'FAIL';
  schemaValid: boolean;
  schemaIssueCodes: string[];
};

/**
 * Runs the statement extractor and validates the shape against parsedImportSchema,
 * returning only aggregate counts and status codes — never row contents or values.
 */
export async function summarizeStatementBuffer(
  data: Buffer,
  password?: string,
): Promise<AggregateImportSummary> {
  const extracted = await new BcaSpikeExtractor().extract({ data, password });

  const rows = extracted.rows.map((row, index) => {
    const needsAttention = row.amount === null || Boolean(row.issue);
    return {
      clientId: `${index}-${row.sourceLine}`,
      type: row.suggestedType,
      amount: row.amount?.toString() ?? null,
      date: row.date,
      description: row.description,
      accountId: DUMMY_ACCOUNT_ID,
      destinationAccountId: null,
      categoryId: null,
      selected: !needsAttention,
      possibleDuplicate: false,
      needsAttention,
      needsReview: row.needsReview,
      issue: row.issue ?? null,
      sourceLine: row.sourceLine,
      suggestedCategoryId: null,
      parsedExistingCount: 0,
      direction: row.direction,
      balance: row.balance?.toString() ?? null,
    };
  });

  const validated = parsedImportSchema.safeParse({
    accountId: DUMMY_ACCOUNT_ID,
    period: extracted.period,
    openingBalance: extracted.openingBalance?.toString() ?? null,
    closingBalance: extracted.closingBalance?.toString() ?? null,
    warnings: extracted.warnings,
    unparsedCount: extracted.unparsed.length,
    rows,
  });

  const parseWarningCount = extracted.warnings.filter((w) => w.kind === 'parse').length;
  const reconciliationWarningCount = extracted.warnings.filter(
    (w) => w.kind === 'reconciliation',
  ).length;

  return {
    periodFound: extracted.period !== null && extracted.period.month > 0,
    openingBalanceFound: extracted.openingBalance !== null,
    closingBalanceFound: extracted.closingBalance !== null,
    rowsParsed: extracted.rows.length,
    needsAttentionCount: rows.filter((r) => r.needsAttention).length,
    needsReviewCount: rows.filter((r) => r.needsReview).length,
    unparsedLineCount: extracted.unparsed.length,
    parseWarningCount,
    reconciliationWarningCount,
    reconciliation: reconciliationWarningCount === 0 ? 'PASS' : 'FAIL',
    schemaValid: validated.success,
    schemaIssueCodes: validated.success
      ? []
      : [...new Set(validated.error.issues.map((issue) => issue.code))],
  };
}
