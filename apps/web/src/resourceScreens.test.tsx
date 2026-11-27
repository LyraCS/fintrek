// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TransactionsPage } from './pages/TransactionsPage.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function renderTransactions(transactions: unknown[]) {
  const responses: Record<string, unknown> = {
    '/api/transactions': { items: transactions, limit: 20, offset: 0 },
    '/api/accounts?limit=100': {
      items: [
        { id: 'a1', name: 'BCA', type: 'BANK', createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'a2', name: 'GoPay', type: 'EWALLET', createdAt: '2026-01-01T00:00:00.000Z' },
      ],
      limit: 100,
      offset: 0,
    },
    '/api/categories?limit=100': { items: [], limit: 100, offset: 0 },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      new Response(JSON.stringify(responses[url] ?? {}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );

  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(createElement(MemoryRouter, null, createElement(TransactionsPage)));
  });
  return host;
}

describe('TransactionsPage', () => {
  it('accepts whole-rupiah digits in the amount field', async () => {
    const view = await renderTransactions([]);
    const amount = view.querySelector('input[inputmode="numeric"]') as HTMLInputElement;
    expect(amount.getAttribute('pattern')).toBe('[0-9]+');
    amount.value = '25000';
    expect(amount.checkValidity()).toBe(true);
    amount.value = '25.000';
    expect(amount.checkValidity()).toBe(false);
  });

  it('shows an explicit empty state when there are no transactions', async () => {
    const view = await renderTransactions([]);
    expect(view.textContent).toContain('Belum ada transaksi');
    expect(view.textContent).toContain('Tambahkan transaksi lewat formulir di atas');
  });

  it('shows sign + visible label and the transfer source and destination', async () => {
    const view = await renderTransactions([
      {
        id: 't1',
        type: 'EXPENSE',
        amount: '25000',
        date: '2026-11-02',
        description: 'KOPI PAGI',
        accountId: 'a1',
        destinationAccountId: null,
        categoryId: null,
        possibleDuplicate: false,
        createdAt: '2026-11-02T00:00:00.000Z',
      },
      {
        id: 't2',
        type: 'TRANSFER',
        amount: '100000',
        date: '2026-11-03',
        description: 'PINDAH SALDO',
        accountId: 'a1',
        destinationAccountId: 'a2',
        categoryId: null,
        possibleDuplicate: true,
        createdAt: '2026-11-03T00:00:00.000Z',
      },
    ]);

    const text = view.textContent ?? '';
    expect(text).toContain('25.000');
    expect(text).toContain('Pengeluaran');
    expect(text).toContain('Transfer');
    expect(text).toContain('BCA → GoPay');
    expect(text).toContain('(kemungkinan duplikat)');
  });
});
