/**
 * Phase 0 contract only. Phase 5 will turn this into the real port that the
 * review UI plugs into; an LLM/vision extractor can implement the same port.
 */
export type RawLine = { line: number; text: string };

export type ExtractedRow = {
  date: string; // YYYY-MM-DD
  description: string;
  amount: bigint | null; // IDR integer rupiah; null = needs attention
  direction: 'DB' | 'CR';
  balance: bigint | null;
  suggestedType: 'INCOME' | 'EXPENSE';
  needsReview: boolean;
  issue?: string;
  sourceLine: number;
};

export type SpikeWarning = {
  kind: 'parse' | 'reconciliation';
  message: string;
};

export type SpikeResult = {
  period: { month: number; year: number } | null;
  openingBalance: bigint | null;
  closingBalance: bigint | null;
  creditTotal?: bigint | null;
  creditCount?: number | null;
  debitTotal?: bigint | null;
  debitCount?: number | null;
  lines: RawLine[];
  rows: ExtractedRow[];
  unparsed: RawLine[];
  warnings: SpikeWarning[];
};

export interface StatementExtractor {
  extract(input: { data: Buffer; password?: string }): Promise<SpikeResult>;
}
