// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BudgetsPage } from './pages/BudgetsPage.js';
import { DashboardPage } from './pages/DashboardPage.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('./lib/auth.js', () => ({
  useAuth: () => ({
    status: 'ready',
    user: { id: 'u1', email: 'demo@fintrack.local' },
    error: null,
    retry: vi.fn(),
  }),
}));

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('DashboardPage and BudgetsPage', () => {
  it('renders summary, accessible chart tables, and over-100% budget progress', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/dashboard/summary')) {
          if (url.includes('/dashboard/statements')) {
          return new Response(
            JSON.stringify({
              month: '2026-11',
              items: [
                {
                  id: 's1',
                  accountId: 'a1',
                  accountName: 'Rekening Melati',
                  month: '2026-11',
                  openingBalance: '819325',
                  closingBalance: '918488',
                  creditTotal: '4062000',
                  creditCount: 10,
                  debitTotal: '3962837',
                  debitCount: 63,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
            JSON.stringify({ month: '2026-11', income: '8500000', expense: '473000', net: '8027000' }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.includes('/dashboard/trend')) {
          if (url.includes('/dashboard/statements')) {
          return new Response(
            JSON.stringify({
              month: '2026-11',
              items: [
                {
                  id: 's1',
                  accountId: 'a1',
                  accountName: 'Rekening Melati',
                  month: '2026-11',
                  openingBalance: '819325',
                  closingBalance: '918488',
                  creditTotal: '4062000',
                  creditCount: 10,
                  debitTotal: '3962837',
                  debitCount: 63,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
            JSON.stringify({
              months: 3,
              endMonth: '2026-11',
              items: [
                { month: '2026-09', income: '0', expense: '0', net: '0' },
                { month: '2026-10', income: '8500000', expense: '300000', net: '8200000' },
                { month: '2026-11', income: '8500000', expense: '473000', net: '8027000' },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.includes('/dashboard/categories')) {
          if (url.includes('/dashboard/statements')) {
          return new Response(
            JSON.stringify({
              month: '2026-11',
              items: [
                {
                  id: 's1',
                  accountId: 'a1',
                  accountName: 'Rekening Melati',
                  month: '2026-11',
                  openingBalance: '819325',
                  closingBalance: '918488',
                  creditTotal: '4062000',
                  creditCount: 10,
                  debitTotal: '3962837',
                  debitCount: 63,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
            JSON.stringify({
              month: '2026-11',
              totalExpense: '473000',
              items: [{ categoryId: 'c1', categoryName: 'Food & Drink', color: null, total: '268000', percent: 57 }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.includes('/dashboard/statements')) {
          return new Response(
            JSON.stringify({
              month: '2026-11',
              items: [
                {
                  id: 's1',
                  accountId: 'a1',
                  accountName: 'Rekening Melati',
                  month: '2026-11',
                  openingBalance: '819325',
                  closingBalance: '918488',
                  creditTotal: '4062000',
                  creditCount: 10,
                  debitTotal: '3962837',
                  debitCount: 63,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            month: '2026-11',
            items: [
              {
                id: 'b1',
                categoryId: 'c1',
                categoryName: 'Food & Drink',
                month: '2026-11',
                limit: '200000',
                spent: '268000',
                remaining: '-68000',
                percent: 134,
                overBudget: true,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }),
    );

    await act(async () => {
      root.render(createElement(MemoryRouter, null, createElement(DashboardPage)));
    });

    const text = host.textContent ?? '';
    expect(text).toContain('Halo, demo');
    expect(text).toContain('Tabel data tren bulanan');
    expect(text).toContain('2026-09');
    expect(text).toContain('Tabel pengeluaran per kategori');
    expect(text).toContain('Food & Drink');
    expect(text).toContain('134% — Melebihi anggaran');
    expect(text).toContain('Ringkasan rekening e-Statement');
    expect(text).toContain('Rekening Melati');
    expect(text).toContain('Mutasi kredit (10x)');
    expect(text).toContain('Mutasi debit (63x)');
  });

  it('renders BudgetsPage empty state and over-budget progress', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/categories')) {
          if (url.includes('/dashboard/statements')) {
          return new Response(
            JSON.stringify({
              month: '2026-11',
              items: [
                {
                  id: 's1',
                  accountId: 'a1',
                  accountName: 'Rekening Melati',
                  month: '2026-11',
                  openingBalance: '819325',
                  closingBalance: '918488',
                  creditTotal: '4062000',
                  creditCount: 10,
                  debitTotal: '3962837',
                  debitCount: 63,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
            JSON.stringify({
              items: [{ id: 'c1', name: 'Food & Drink', kind: 'EXPENSE', isDefault: true, color: null, createdAt: '2026-01-01' }],
              limit: 100,
              offset: 0,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.includes('/dashboard/statements')) {
          return new Response(
            JSON.stringify({
              month: '2026-11',
              items: [
                {
                  id: 's1',
                  accountId: 'a1',
                  accountName: 'Rekening Melati',
                  month: '2026-11',
                  openingBalance: '819325',
                  closingBalance: '918488',
                  creditTotal: '4062000',
                  creditCount: 10,
                  debitTotal: '3962837',
                  debitCount: 63,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            month: '2026-11',
            items: [
              {
                id: 'b1',
                categoryId: 'c1',
                categoryName: 'Food & Drink',
                month: '2026-11',
                limit: '200000',
                spent: '268000',
                remaining: '-68000',
                percent: 134,
                overBudget: true,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }),
    );

    await act(async () => {
      root.render(createElement(MemoryRouter, null, createElement(BudgetsPage)));
    });

    const text = host.textContent ?? '';
    expect(text).toContain('Food & Drink');
    expect(text).toContain('134% — Melebihi anggaran');
    expect(host.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('134');
  });
});
