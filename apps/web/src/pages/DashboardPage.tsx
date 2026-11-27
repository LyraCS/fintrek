import { formatIDR } from '@fintrack/shared/money';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Amount } from '../components/Amount.js';
import { StateView } from '../components/StateView.js';
import {
  api,
  errorMessage,
  type BudgetProgressItem,
  type DashboardCategories,
  type DashboardSummary,
  type DashboardTrend,
  type StatementSummaryItem,
} from '../lib/api.js';
import { useAuth } from '../lib/auth.js';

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

export function DashboardPage() {
  const { user } = useAuth();
  const [month, setMonth] = useState(defaultJakartaMonth);
  const [monthsRange, setMonthsRange] = useState(6);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [trend, setTrend] = useState<DashboardTrend | null>(null);
  const [categories, setCategories] = useState<DashboardCategories | null>(null);
  const [budgets, setBudgets] = useState<BudgetProgressItem[]>([]);
  const [statements, setStatements] = useState<StatementSummaryItem[]>([]);

  const loadDashboard = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      const q = `month=${encodeURIComponent(month)}`;
      const [s, t, c, b, st] = await Promise.all([
        api<DashboardSummary>(`/dashboard/summary?${q}`),
        api<DashboardTrend>(`/dashboard/trend?months=${monthsRange}&${q}`),
        api<DashboardCategories>(`/dashboard/categories?${q}`),
        api<{ month: string; items: BudgetProgressItem[] }>(`/dashboard/budgets?${q}`),
        api<{ month: string; items: StatementSummaryItem[] }>(`/dashboard/statements?${q}`),
      ]);
      setSummary(s);
      setTrend(t);
      setCategories(c);
      setBudgets(b.items);
      setStatements(st.items);
      setStatus('ready');
    } catch (failure) {
      setError(errorMessage(failure));
      setStatus('error');
    }
  }, [month, monthsRange]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const income = summary ? BigInt(summary.income) : 0n;
  const expense = summary ? BigInt(summary.expense) : 0n;
  const net = summary ? BigInt(summary.net) : 0n;
  const netSign = net > 0n ? '+' : net < 0n ? '\u2212' : '';
  const netAbs = net < 0n ? -net : net;
  const netLabel = net > 0n ? 'Surplus' : net < 0n ? 'Defisit' : 'Imbang';

  const trendChartData = (trend?.items ?? []).map((item) => ({
    month: item.month,
    Pemasukan: Number(item.income),
    Pengeluaran: Number(item.expense),
  }));

  const categoryChartData = (categories?.items ?? []).map((item) => ({
    name: item.categoryName,
    Pengeluaran: Number(item.total),
  }));

  const hasAnyData =
    income > 0n ||
    expense > 0n ||
    (trend?.items.some((i) => i.income !== '0' || i.expense !== '0') ?? false) ||
    budgets.length > 0 ||
    statements.length > 0;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Ringkasan</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Halo, {user?.email.split('@')[0]}
          </h1>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-2">
            <label htmlFor="dashboard-month" className="text-sm font-medium text-ink">
              Bulan
            </label>
            <input
              id="dashboard-month"
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className="min-h-11 rounded-lg border border-line bg-surface px-4 text-sm text-ink"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="dashboard-range" className="text-sm font-medium text-ink">
              Rentang tren
            </label>
            <select
              id="dashboard-range"
              value={monthsRange}
              onChange={(event) => setMonthsRange(Number(event.target.value))}
              className="min-h-11 rounded-lg border border-line bg-surface px-4 text-sm text-ink"
            >
              <option value={3}>3 bulan</option>
              <option value={6}>6 bulan</option>
              <option value={12}>12 bulan</option>
            </select>
          </div>
        </div>
      </header>

      {status === 'loading' && <StateView variant="loading" title="Memuat ringkasan..." />}
      {status === 'error' && (
        <StateView
          variant="error"
          title="Gagal memuat ringkasan"
          description={error ?? undefined}
          actionLabel="Coba lagi"
          onAction={() => void loadDashboard()}
        />
      )}

      {status === 'ready' && (
        <>
          <section aria-label="Ringkasan jumlah" className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-surface p-5">
              <Amount value={income} kind="INCOME" />
            </div>
            <div className="rounded-xl border border-line bg-surface p-5">
              <Amount value={expense} kind="EXPENSE" />
            </div>
            <div className="rounded-xl border border-line bg-surface p-5">
              <span className="flex flex-col items-end gap-1 text-right tabular-nums">
                <span className="text-xl font-semibold text-ink">
                  {netSign ? `${netSign} ${formatIDR(netAbs)}` : formatIDR(0n)}
                </span>
                <span className="text-xs font-medium uppercase tracking-wide text-muted">
                  Selisih ({netLabel})
                </span>
              </span>
            </div>
          </section>

          <p className="-mt-4 text-sm text-muted">
            Transfer tidak dihitung sebagai pemasukan atau pengeluaran.
          </p>

          {!hasAnyData ? (
            <StateView
              variant="empty"
              title="Belum ada transaksi"
              description="Mulai dengan membuat akun atau mengimpor e-Statement BCA agar ringkasan, grafik tren, dan anggaran terisi."
              actionLabel="Impor e-Statement"
              actionTo="/imports"
            />
          ) : (
            <div className="flex flex-col gap-8">
              {statements.length > 0 && (
                <section
                  aria-label="Ringkasan rekening dari e-Statement"
                  className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5"
                >
                  <h2 className="text-base font-semibold text-ink">
                    Ringkasan rekening e-Statement ({month})
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {statements.map((st) => (
                      <div key={st.id} className="flex flex-col gap-3 rounded-lg border border-line p-4">
                        <h3 className="font-semibold text-ink">{st.accountName}</h3>
                        <dl className="grid grid-cols-2 gap-y-2 text-sm">
                          <dt className="text-muted">Saldo awal</dt>
                          <dd className="text-right font-medium tabular-nums text-ink">
                            {formatIDR(BigInt(st.openingBalance))}
                          </dd>
                          <dt className="text-muted">Mutasi kredit ({st.creditCount}x)</dt>
                          <dd className="text-right font-medium tabular-nums text-ink">
                            + {formatIDR(BigInt(st.creditTotal))}
                          </dd>
                          <dt className="text-muted">Mutasi debit ({st.debitCount}x)</dt>
                          <dd className="text-right font-medium tabular-nums text-ink">
                            − {formatIDR(BigInt(st.debitTotal))}
                          </dd>
                          <dt className="border-t border-line pt-2 font-medium text-ink">Saldo akhir</dt>
                          <dd className="border-t border-line pt-2 text-right font-semibold tabular-nums text-ink">
                            {formatIDR(BigInt(st.closingBalance))}
                          </dd>
                        </dl>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section
                aria-label="Tren bulanan"
                className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5"
              >
                <h2 className="text-base font-semibold text-ink">
                  Tren {monthsRange} bulan terakhir
                </h2>
                <div className="h-64 w-full min-w-0" aria-hidden="true">
                  <ResponsiveContainer width="100%" height="100%" minWidth={240} minHeight={200}>
                    <BarChart data={trendChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} width={80} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="Pemasukan" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Pengeluaran" fill="#b91c1c" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[28rem] text-left text-sm">
                    <caption className="sr-only">Tabel data tren bulanan</caption>
                    <thead className="border-b border-line text-muted">
                      <tr>
                        <th scope="col" className="py-2 pr-4">Bulan</th>
                        <th scope="col" className="py-2 px-4 text-right">Pemasukan (+)</th>
                        <th scope="col" className="py-2 px-4 text-right">Pengeluaran (−)</th>
                        <th scope="col" className="py-2 pl-4 text-right">Selisih</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(trend?.items ?? []).map((row) => {
                        const rowNet = BigInt(row.net);
                        const rowSign = rowNet > 0n ? '+' : rowNet < 0n ? '\u2212' : '';
                        const rowAbs = rowNet < 0n ? -rowNet : rowNet;
                        return (
                          <tr key={row.month} className="border-b border-line last:border-0">
                            <td className="py-2 pr-4 font-medium tabular-nums">{row.month}</td>
                            <td className="py-2 px-4 text-right tabular-nums">
                              + {formatIDR(BigInt(row.income))}
                            </td>
                            <td className="py-2 px-4 text-right tabular-nums">
                              − {formatIDR(BigInt(row.expense))}
                            </td>
                            <td className="py-2 pl-4 text-right tabular-nums">
                              {rowSign ? `${rowSign} ${formatIDR(rowAbs)}` : formatIDR(0n)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <section
                aria-label="Rincian kategori pengeluaran"
                className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5"
              >
                <h2 className="text-base font-semibold text-ink">
                  Pengeluaran per kategori ({month})
                </h2>
                {categoryChartData.length === 0 ? (
                  <p className="text-sm text-muted">Belum ada pengeluaran pada bulan ini.</p>
                ) : (
                  <>
                    <div className="h-64 w-full min-w-0" aria-hidden="true">
                      <ResponsiveContainer width="100%" height="100%" minWidth={240} minHeight={200}>
                        <BarChart data={categoryChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                          <YAxis tick={{ fontSize: 12 }} width={80} />
                          <Tooltip />
                          <Bar dataKey="Pengeluaran" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[24rem] text-left text-sm">
                        <caption className="sr-only">Tabel pengeluaran per kategori</caption>
                        <thead className="border-b border-line text-muted">
                          <tr>
                            <th scope="col" className="py-2 pr-4">Kategori</th>
                            <th scope="col" className="py-2 px-4 text-right">Pengeluaran (−)</th>
                            <th scope="col" className="py-2 pl-4 text-right">Porsi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(categories?.items ?? []).map((item) => (
                            <tr
                              key={item.categoryId ?? 'uncategorized'}
                              className="border-b border-line last:border-0"
                            >
                              <td className="py-2 pr-4 font-medium">{item.categoryName}</td>
                              <td className="py-2 px-4 text-right tabular-nums">
                                − {formatIDR(BigInt(item.total))}
                              </td>
                              <td className="py-2 pl-4 text-right tabular-nums">{item.percent}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>

              <section
                aria-label="Progres anggaran"
                className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-ink">Progres anggaran ({month})</h2>
                  <Link to="/budgets" className="text-sm font-medium text-accent underline underline-offset-4">
                    Kelola anggaran
                  </Link>
                </div>
                {budgets.length === 0 ? (
                  <p className="text-sm text-muted">Belum ada anggaran untuk bulan ini.</p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {budgets.map((item) => {
                      const barWidth = Math.min(100, Math.max(0, item.percent));
                      return (
                        <div
                          key={item.id}
                          className="flex flex-col gap-2 rounded-lg border border-line p-4"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-medium text-ink">{item.categoryName}</span>
                            <span
                              className={`text-sm font-semibold tabular-nums ${
                                item.overBudget ? 'text-danger' : 'text-ink'
                              }`}
                            >
                              {item.percent}%{item.overBudget ? ' — Melebihi anggaran' : ''}
                            </span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label={`Progres anggaran ${item.categoryName}`}
                            aria-valuenow={item.percent}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="h-2.5 w-full overflow-hidden rounded-full border border-line bg-canvas"
                          >
                            <div
                              className={`h-full ${item.overBudget ? 'bg-danger' : 'bg-accent'}`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          <p className="text-xs text-muted tabular-nums">
                            {formatIDR(BigInt(item.spent))} / {formatIDR(BigInt(item.limit))}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
