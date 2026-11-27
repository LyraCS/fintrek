// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportsPage } from './pages/ImportsPage.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const ACCOUNT_2 = '22222222-2222-4222-8222-222222222222';
const CAT_EXPENSE = '33333333-3333-4333-8333-333333333333';
const CAT_INCOME = '44444444-4444-4444-8444-444444444444';

const draft = {
  accountId: ACCOUNT,
  period: { month: 3, year: 2026 },
  openingBalance: '2450000',
  closingBalance: '2450001',
  creditTotal: null,
  creditCount: null,
  debitTotal: null,
  debitCount: null,
  warnings: [{ kind: 'reconciliation', message: 'Balance mismatch: expected 2450000 but statement says 2450001.' }],
  unparsedCount: 1,
  rows: [
    {
      clientId: '0-10',
      type: 'EXPENSE',
      amount: '25000',
      date: '2026-03-02',
      description: 'KOPI',
      accountId: ACCOUNT,
      destinationAccountId: null,
      categoryId: CAT_EXPENSE,
      selected: false,
      possibleDuplicate: true,
      needsAttention: false,
      needsReview: false,
      issue: null,
      sourceLine: 10,
      suggestedCategoryId: CAT_EXPENSE,
      parsedExistingCount: 1,
      direction: 'DB' as const,
      balance: null,
    },
    {
      clientId: '1-11',
      type: 'EXPENSE',
      amount: null,
      date: '2026-03-03',
      description: 'TRSF E-BANKING',
      accountId: ACCOUNT,
      destinationAccountId: null,
      categoryId: null,
      selected: false,
      possibleDuplicate: false,
      needsAttention: true,
      needsReview: true,
      issue: 'Amount has non-zero decimals; IDR is an integer currency.',
      sourceLine: 11,
      suggestedCategoryId: null,
      parsedExistingCount: 0,
      direction: 'DB' as const,
      balance: null,
    },
  ],
};

vi.mock('./lib/api.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lib/api.js')>();
  return {
    ...actual,
    apiForm: vi.fn(async () => draft),
    apiBlob: vi.fn(async () => new Blob(['%PDF-1.4'], { type: 'application/pdf' })),
  };
});

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const body = url.includes('accounts')
        ? {
            items: [
              { id: ACCOUNT, name: 'Utama', type: 'BANK', createdAt: '2026-01-01' },
              { id: ACCOUNT_2, name: 'Tabungan', type: 'BANK', createdAt: '2026-01-01' },
            ],
            limit: 100,
            offset: 0,
          }
        : {
            items: [
              { id: CAT_EXPENSE, name: 'Makan', kind: 'EXPENSE', isDefault: true, color: null, createdAt: '2026-01-01' },
              { id: CAT_INCOME, name: 'Gaji', kind: 'INCOME', isDefault: true, color: null, createdAt: '2026-01-01' },
            ],
            limit: 100,
            offset: 0,
          };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function openDraft() {
  await act(async () => {
    root.render(createElement(ImportsPage));
  });
  const select = host.querySelector('select') as HTMLSelectElement;
  act(() => {
    select.value = ACCOUNT;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const sample = [...host.querySelectorAll('button')].find((button) =>
    button.textContent?.includes('Coba dengan contoh'),
  ) as HTMLButtonElement;
  await act(async () => {
    sample.click();
  });
}

describe('ImportsPage review screen', () => {
  it('shows an empty state before a statement is loaded', async () => {
    await act(async () => {
      root.render(createElement(ImportsPage));
    });
    expect(host.textContent).toContain('Belum ada berkas untuk ditinjau');
  });

  it('shows warnings, the draft notice, and leaves duplicates unchecked', async () => {
    await openDraft();
    const text = host.textContent ?? '';
    expect(text).toContain('Periksa kembali sebelum menyimpan');
    expect(text).toContain('Balance mismatch');
    expect(text).toContain('Draft hanya ada di browser ini');
    expect(text).toContain('Amount has non-zero decimals');
    expect(text).toContain('1 baris tidak dapat dibaca');

    const checkboxes = host.querySelectorAll('input[type="checkbox"]');
    expect(checkboxes).toHaveLength(2);
    expect((checkboxes[0] as HTMLInputElement).checked).toBe(false);
    expect((checkboxes[1] as HTMLInputElement).disabled).toBe(true);
  });

  it('removes a row and shows the empty state when all rows are gone', async () => {
    await openDraft();
    for (let remaining = 2; remaining > 0; remaining -= 1) {
      const remove = [...host.querySelectorAll('button')].find((button) =>
        button.textContent?.includes('Hapus baris'),
      ) as HTMLButtonElement;
      await act(async () => {
        remove.click();
      });
    }
    expect(host.textContent).toContain('Semua baris dihapus');
  });

  it('clears incompatible category when switching type and enables destination for TRANSFER', async () => {
    await openDraft();

    const typeSelect = host.querySelector('select[aria-label="Jenis baris 1"]') as HTMLSelectElement;
    const categorySelect = host.querySelector('select[aria-label="Kategori baris 1"]') as HTMLSelectElement;
    const destSelect = host.querySelector('select[aria-label="Akun tujuan baris 1"]') as HTMLSelectElement;

    expect(categorySelect.value).toBe(CAT_EXPENSE);
    expect(destSelect.disabled).toBe(true);

    act(() => {
      typeSelect.value = 'INCOME';
      typeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(categorySelect.value).toBe('');
    expect(destSelect.disabled).toBe(true);

    act(() => {
      typeSelect.value = 'TRANSFER';
      typeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(categorySelect.disabled).toBe(true);
    expect(destSelect.disabled).toBe(false);
  });
});
