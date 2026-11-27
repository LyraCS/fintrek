import { describe, expect, it } from 'vitest';
import { amountPresentation, formatIDR } from './money.js';

describe('formatIDR', () => {
  it('uses id-ID grouping for whole rupiah', () => {
    expect(formatIDR(8_500_000n)).toContain('8.500.000');
    expect(formatIDR(25_000)).toContain('25.000');
    expect(formatIDR(0n)).toContain('0');
  });

  it('never shows fractional digits for integer IDR', () => {
    expect(formatIDR(25_000)).not.toMatch(/,\d/);
  });
});

describe('amountPresentation', () => {
  it('gives every kind a sign or label, never color alone', () => {
    expect(amountPresentation('INCOME')).toEqual({ sign: '+', label: 'Pemasukan' });
    expect(amountPresentation('EXPENSE')).toEqual({ sign: '\u2212', label: 'Pengeluaran' });
    expect(amountPresentation('TRANSFER')).toEqual({ sign: '', label: 'Transfer' });
  });
});
