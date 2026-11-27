import type {
  ExtractedRow,
  RawLine,
  SpikeResult,
  SpikeWarning,
  StatementExtractor,
} from './StatementExtractor.js';
import { extractLines } from './textLines.js';

const MONTHS: Record<string, number> = {
  JANUARI: 1,
  FEBRUARI: 2,
  MARET: 3,
  APRIL: 4,
  MEI: 5,
  JUNI: 6,
  JULI: 7,
  AGUSTUS: 8,
  SEPTEMBER: 9,
  OKTOBER: 10,
  NOVEMBER: 11,
  DESEMBER: 12,
};

const START_LINE = /^(\d{2})\/(\d{2})\s+(.+)$/;

type Money = { value: bigint; nonZeroDecimals: boolean; hasComma: boolean };

function toRupiah(token: string): Money | null {
  const hasComma = token.includes(',');
  const match = token.replace(/,/g, '').match(/^(\d+)\.(\d{2})$/);
  if (!match) return null;
  const cents = Number(match[2]);
  const base = BigInt(match[1]);
  return {
    value: cents >= 50 ? base + BigInt(1) : base,
    nonZeroDecimals: cents !== 0,
    hasComma,
  };
}

type AmountLine = {
  amount: Money;
  direction: 'DB' | 'CR';
  balance: bigint | null;
  source: RawLine;
};

/** One amount per transaction line; ignores glued detail lines like `00000.00Shop`. */
function findAmountLine(lines: RawLine[]): AmountLine | null {
  for (const source of lines) {
    const tokens = source.text.split(/\s+/).filter(Boolean);
    let amount: Money | null = null;
    let direction: 'DB' | 'CR' = 'CR';
    let balance: bigint | null = null;

    for (const token of tokens) {
      if (token === 'DB' || token === 'CR') {
        direction = token;
        continue;
      }
      const money = toRupiah(token);
      if (!money) continue;
      if (amount === null) amount = money;
      else if (money.hasComma && !money.nonZeroDecimals) balance = money.value;
    }

    if (!amount) continue;
    // `34000.00` on its own is a transfer detail, not a transaction.
    if (!amount.hasComma && direction === 'CR' && balance === null) continue;
    return { amount, direction, balance, source };
  }
  return null;
}

function isChrome(text: string): boolean {
  return (
    text.includes('TANGGAL KETERANGAN') ||
    text.includes('PERIODE :') ||
    text.includes('MATA UANG :') ||
    text.includes('HALAMAN') ||
    text.includes('Bersambung') ||
    text.includes('CATATAN') ||
    text.includes('NO. REKENING') ||
    text.includes('REKENING TAHAPAN') ||
    text.startsWith('KCP ') ||
    text.startsWith('JL. ') ||
    text === 'INDONESIA' ||
    /^\d+ \/ \d+$/.test(text) ||
    /^[A-Z ]+ \d{5}$/.test(text) ||
    text.startsWith('•') ||
    text.startsWith('- ')
  );
}

function balanceFrom(text: string): { value: bigint; nonZeroDecimals: boolean } | null {
  const match = text.match(/([\d,]+\.\d{2})\s*$/);
  if (!match) return null;
  const money = toRupiah(match[1]);
  return money ? { value: money.value, nonZeroDecimals: money.nonZeroDecimals } : null;
}

function mutasiFrom(text: string): { total: bigint; count: number | null } | null {
  const match = text.match(/([\d,]+\.\d{2})(?:\s+(\d+))?\s*$/);
  if (!match) return null;
  const money = toRupiah(match[1]);
  if (!money) return null;
  return { total: money.value, count: match[2] ? Number(match[2]) : null };
}

export class BcaSpikeExtractor implements StatementExtractor {
  async extract(input: { data: Buffer; password?: string }): Promise<SpikeResult> {
    const lines = await extractLines(input);
    const warnings: SpikeWarning[] = [];

    const periodLine = lines.find((item) => /PERIODE\s*:\s*([A-Z]+)\s+(\d{4})/.exec(item.text));
    const periodMatch = periodLine?.text.match(/PERIODE\s*:\s*([A-Z]+)\s+(\d{4})/);
    const period = periodMatch
      ? { month: MONTHS[periodMatch[1]] ?? 0, year: Number(periodMatch[2]) }
      : null;
    if (!period || period.month === 0) {
      warnings.push({ kind: 'parse', message: 'Period/year not found; dates cannot be resolved.' });
    }

    let openingBalance: bigint | null = null;
    let closingBalance: bigint | null = null;
    let creditTotal: bigint | null = null;
    let creditCount: number | null = null;
    let debitTotal: bigint | null = null;
    let debitCount: number | null = null;
    let warnedOpeningDecimals = false;
    let warnedClosingDecimals = false;
    for (const item of lines) {
      if (/SALDO AWAL/.test(item.text)) {
        const value = balanceFrom(item.text);
        if (value) openingBalance = value.value;
        if (value?.nonZeroDecimals && !warnedOpeningDecimals) {
          warnedOpeningDecimals = true;
          warnings.push({ kind: 'parse', message: 'Opening balance has non-zero decimals.' });
        }
      }
      if (/SALDO AKHIR/.test(item.text)) {
        const value = balanceFrom(item.text);
        if (value) closingBalance = value.value;
        if (value?.nonZeroDecimals && !warnedClosingDecimals) {
          warnedClosingDecimals = true;
          warnings.push({ kind: 'parse', message: 'Closing balance has non-zero decimals.' });
        }
      }
      if (/MUTASI CR/.test(item.text)) {
        const mutasi = mutasiFrom(item.text);
        if (mutasi) {
          creditTotal = mutasi.total;
          creditCount = mutasi.count;
        }
      }
      if (/MUTASI DB/.test(item.text)) {
        const mutasi = mutasiFrom(item.text);
        if (mutasi) {
          debitTotal = mutasi.total;
          debitCount = mutasi.count;
        }
      }
    }

    type Group = { start: RawLine; continuation: RawLine[] };
    const groups: Group[] = [];
    let current: Group | null = null;
    let inHeader = true;
    for (const item of lines) {
      if (inHeader) {
        if (item.text.includes('TANGGAL KETERANGAN')) inHeader = false;
        continue;
      }
      // A page break repeats the header but does NOT end a transaction:
      // the continuation lines belong to the row that started on the previous page.
      if (item.text.includes('Bersambung')) {
        inHeader = true;
        continue;
      }
      if (/SALDO AWAL|SALDO AKHIR|MUTASI CR|MUTASI DB|TOTAL DEBET|TOTAL KREDIT/.test(item.text)) {
        current = null;
        continue;
      }
      if (isChrome(item.text)) continue;
      const match = item.text.match(START_LINE);
      if (match) {
        current = { start: item, continuation: [] };
        groups.push(current);
      } else if (current) {
        current.continuation.push(item);
      }
    }

    const rows: ExtractedRow[] = [];
    const unparsed: RawLine[] = [];

    for (const group of groups) {
      const match = group.start.text.match(START_LINE)!;
      const day = Number(match[1]);
      const month = Number(match[2]);
      const date = period
        ? `${period.year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
        : '0000-00-00';

      const amountLine = findAmountLine([group.start, ...group.continuation]);
      if (!amountLine) {
        unparsed.push(group.start, ...group.continuation);
        continue;
      }

      const stripAmounts = (text: string): string =>
        text.replace(/[\d,]+\.\d{2}/g, '').replace(/\b(?:DB|CR)\b/g, '');
      const startText =
        amountLine.source.line === group.start.line ? stripAmounts(match[3]) : match[3];
      const descriptionParts = [
        startText,
        ...group.continuation.map((item) =>
          item.line === amountLine.source.line ? stripAmounts(item.text) : item.text,
        ),
      ]
        .filter((text) => !toRupiah(text) && text.trim().length > 0)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      const transferCandidate = /TRSF E-BANKING/i.test(descriptionParts);

      rows.push({
        date,
        description: descriptionParts,
        amount: amountLine.amount.value,
        direction: amountLine.direction,
        balance: amountLine.balance,
        suggestedType: amountLine.direction === 'DB' ? 'EXPENSE' : 'INCOME',
        needsReview: transferCandidate,
        issue: undefined,
        sourceLine: amountLine.source.line,
      });
    }

    if (unparsed.length > 0) {
      warnings.push({
        kind: 'parse',
        message: `${unparsed.length} line(s) could not be turned into a row; review them manually.`,
      });
    }

    const usable = rows.filter((row) => row.amount !== null);
    if (usable.length !== rows.length) {
      warnings.push({
        kind: 'reconciliation',
        message: `${rows.length - usable.length} row(s) were excluded from reconciliation.`,
      });
    }

    if (openingBalance === null || closingBalance === null) {
      warnings.push({
        kind: 'reconciliation',
        message: 'Reconciliation skipped: opening or closing balance not found.',
      });
    } else {
      let credits = BigInt(0);
      let debits = BigInt(0);
      for (const row of usable) {
        if (row.amount === null) continue;
        if (row.direction === 'CR') credits += row.amount;
        else debits += row.amount;
      }
      const expected = openingBalance + credits - debits;
      if (expected !== closingBalance) {
        warnings.push({
          kind: 'reconciliation',
          message: `Balance mismatch: expected ${expected.toString()} but statement says ${closingBalance.toString()} (delta ${(closingBalance - expected).toString()}).`,
        });
      }
    }

    return {
      period,
      openingBalance,
      closingBalance,
      creditTotal,
      creditCount,
      debitTotal,
      debitCount,
      lines,
      rows,
      unparsed,
      warnings,
    };
  }
}
