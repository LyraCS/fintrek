import { formatIDR } from '@fintrack/shared/money';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/Button.js';
import { SelectField } from '../components/SelectField.js';
import { StateView } from '../components/StateView.js';
import { TextField } from '../components/TextField.js';
import { api, errorMessage, type BudgetProgressItem, type Category } from '../lib/api.js';
import { useList } from '../lib/useList.js';

function defaultJakartaMonth(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === 'year')!.value;
  const month = parts.find((part) => part.type === 'month')!.value;
  return `${year}-${month}`;
}

export function BudgetsPage() {
  const categories = useList<Category>('/categories?kind=EXPENSE&limit=100');
  const [month, setMonth] = useState(defaultJakartaMonth);
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [items, setItems] = useState<BudgetProgressItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadBudgets = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      const response = await api<{ month: string; items: BudgetProgressItem[] }>(
        `/budgets?month=${encodeURIComponent(month)}`,
      );
      setItems(response.items);
      setStatus('ready');
    } catch (failure) {
      setError(errorMessage(failure));
      setStatus('error');
    }
  }, [month]);

  useEffect(() => {
    void loadBudgets();
  }, [loadBudgets]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await api('/budgets', {
        method: 'PUT',
        body: JSON.stringify({ categoryId, month, amount }),
      });
      setAmount('');
      await loadBudgets();
    } catch (failure) {
      setFormError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string, name: string) => {
    if (!window.confirm(`Hapus anggaran untuk ${name}?`)) return;
    setFormError(null);
    try {
      await api(`/budgets/${id}`, { method: 'DELETE' });
      await loadBudgets();
    } catch (failure) {
      setFormError(errorMessage(failure));
    }
  };

  const expenseCategories = categories.items.map((item) => ({ value: item.id, label: item.name }));

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Perencanaan</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Anggaran</h1>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="budget-filter-month" className="text-sm font-medium text-ink">
            Bulan
          </label>
          <input
            id="budget-filter-month"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="min-h-11 rounded-lg border border-line bg-surface px-4 text-sm text-ink"
          />
        </div>
      </header>

      {categories.status === 'error' ? (
        <StateView
          variant="error"
          title="Gagal memuat kategori"
          description={categories.error ?? undefined}
          actionLabel="Coba lagi"
          onAction={categories.reload}
        />
      ) : (
        <form
          onSubmit={onSubmit}
          className="grid gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_auto] lg:items-end"
        >
          <SelectField
            label="Kategori pengeluaran"
            value={categoryId}
            options={[{ value: '', label: 'Pilih kategori' }, ...expenseCategories]}
            onChange={(event) => setCategoryId(event.target.value)}
            required
          />
          <TextField
            label="Batas bulanan (Rp)"
            type="text"
            inputMode="numeric"
            pattern="[0-9]+"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="500000"
            required
          />
          <Button type="submit" loading={busy} disabled={!categoryId}>
            Simpan anggaran
          </Button>
          {formError && (
            <p role="alert" className="text-sm font-medium text-danger sm:col-span-2 lg:col-span-3">
              {formError}
            </p>
          )}
        </form>
      )}

      {status === 'loading' && <StateView variant="loading" title="Memuat anggaran..." />}
      {status === 'error' && (
        <StateView
          variant="error"
          title="Gagal memuat anggaran"
          description={error ?? undefined}
          actionLabel="Coba lagi"
          onAction={() => void loadBudgets()}
        />
      )}
      {status === 'ready' && items.length === 0 && (
        <StateView
          variant="empty"
          title="Belum ada anggaran untuk bulan ini"
          description="Tetapkan batas pengeluaran per kategori agar pengeluaran tetap terkontrol."
        />
      )}
      {status === 'ready' && items.length > 0 && (
        <div className="grid gap-4">
          {items.map((item) => {
            const spent = BigInt(item.spent);
            const limit = BigInt(item.limit);
            const remaining = BigInt(item.remaining);
            const barWidth = Math.min(100, Math.max(0, item.percent));
            return (
              <article
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-ink">{item.categoryName}</h2>
                    <p className="mt-1 text-sm text-muted tabular-nums">
                      Terpakai {formatIDR(spent)} dari {formatIDR(limit)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        item.overBudget ? 'text-danger' : 'text-ink'
                      }`}
                    >
                      {item.percent}%{item.overBudget ? ' — Melebihi anggaran' : ''}
                    </span>
                    <Button
                      variant="secondary"
                      className="px-3 py-2 text-xs"
                      onClick={() => void onDelete(item.id, item.categoryName)}
                    >
                      Hapus
                    </Button>
                  </div>
                </div>

                <div
                  role="progressbar"
                  aria-label={`Progres anggaran ${item.categoryName}`}
                  aria-valuenow={item.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-3 w-full overflow-hidden rounded-full bg-canvas border border-line"
                >
                  <div
                    className={`h-full ${item.overBudget ? 'bg-danger' : 'bg-accent'}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>

                <p className="text-xs text-muted tabular-nums">
                  {remaining >= 0n
                    ? `Sisa anggaran: ${formatIDR(remaining)}`
                    : `Melebihi batas sebesar: ${formatIDR(-remaining)}`}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
