export type AmountKind = 'INCOME' | 'EXPENSE' | 'TRANSFER';

const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

/** Whole rupiah only; no floating-point money anywhere in the app. */
export function formatIDR(value: bigint | number): string {
  return idr.format(value);
}

/** Sign + visible label: meaning never depends on color. */
export function amountPresentation(kind: AmountKind): { sign: string; label: string } {
  if (kind === 'INCOME') return { sign: '+', label: 'Pemasukan' };
  if (kind === 'EXPENSE') return { sign: '\u2212', label: 'Pengeluaran' };
  return { sign: '', label: 'Transfer' };
}
