import { formatIDR } from '@fintrack/shared/money';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Button } from '../components/Button.js';
import { SelectField } from '../components/SelectField.js';
import { StateView } from '../components/StateView.js';
import { TextField } from '../components/TextField.js';
import {
  api,
  apiBlob,
  apiForm,
  errorMessage,
  type Account,
  type Category,
  type ParsedImport,
} from '../lib/api.js';
import { useList } from '../lib/useList.js';

const TYPES = [
  { value: 'EXPENSE', label: 'Pengeluaran' },
  { value: 'INCOME', label: 'Pemasukan' },
  { value: 'TRANSFER', label: 'Transfer' },
] as const;

type Row = ParsedImport['rows'][number];

function isValidPositiveAmount(value: string | null): boolean {
  return value !== null && /^[1-9]\d*$/.test(value);
}

export function ImportsPage() {
  const accounts = useList<Account>('/accounts?limit=100');
  const categories = useList<Category>('/categories?limit=100');
  const [accountId, setAccountId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [draft, setDraft] = useState<ParsedImport | null>(null);
  const [parsing, setParsing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const changeRow = (clientId: string, change: Partial<Row>) => {
    setDraft((current) =>
      current
        ? {
            ...current,
            rows: current.rows.map((row) => (row.clientId === clientId ? { ...row, ...change } : row)),
          }
        : current,
    );
  };

  const removeRow = (clientId: string) => {
    setDraft((current) =>
      current ? { ...current, rows: current.rows.filter((row) => row.clientId !== clientId) } : current,
    );
  };

  const runParse = async (chosen: File) => {
    setError(null);
    setResult(null);
    setDraft(null);
    setParsing(true);
    try {
      const form = new FormData();
      form.append('file', chosen);
      form.append('accountId', accountId);
      if (password) form.append('password', password);
      setDraft(await apiForm<ParsedImport>('/imports/parse', form));
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setParsing(false);
      setPassword('');
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (file) void runParse(file);
  };

  const onSample = async () => {
    setError(null);
    if (!accountId) {
      setError('Pilih akun tujuan terlebih dahulu.');
      return;
    }
    setParsing(true);
    try {
      const blob = await apiBlob('/imports/sample');
      await runParse(new File([blob], 'contoh-statement-fiktif.pdf', { type: 'application/pdf' }));
    } catch (failure) {
      setError(errorMessage(failure));
      setParsing(false);
    }
  };

  const onConfirm = async () => {
    if (!draft) return;
    const rows = draft.rows.filter((row) => row.selected);
    setError(null);
    setResult(null);
    setConfirming(true);
    try {
      const statementSummary =
        draft.period &&
        draft.period.month >= 1 &&
        draft.period.month <= 12 &&
        draft.openingBalance !== null &&
        draft.closingBalance !== null
          ? {
              month: `${draft.period.year}-${String(draft.period.month).padStart(2, '0')}`,
              openingBalance: draft.openingBalance,
              closingBalance: draft.closingBalance,
              creditTotal: draft.creditTotal ?? '0',
              creditCount: draft.creditCount ?? 0,
              debitTotal: draft.debitTotal ?? '0',
              debitCount: draft.debitCount ?? 0,
            }
          : undefined;
      const saved = await api<{ created: number; skipped: number }>('/imports/confirm', {
        method: 'POST',
        body: JSON.stringify({ accountId: draft.accountId, rows, statementSummary }),
      });
      setResult(`${saved.created} transaksi disimpan. ${saved.skipped} baris dilewati karena sudah ada.`);
      setDraft(null);
      setFile(null);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setConfirming(false);
    }
  };

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    setFile(event.target.files?.[0] ?? null);
  };

  const categoryOptions = (row: Row) => [
    { value: '', label: 'Tanpa kategori' },
    ...categories.items
      .filter((category) => category.kind === row.type)
      .map((category) => ({ value: category.id, label: category.name })),
  ];

  const accountOptions = accounts.items.map((account) => ({ value: account.id, label: account.name }));
  const selectedCount = draft?.rows.filter((row) => row.selected).length ?? 0;
  const needsAttentionCount = draft?.rows.filter((row) => row.needsAttention).length ?? 0;
  const needsReviewCount = draft?.rows.filter((row) => row.needsReview).length ?? 0;
  const supportError = accounts.status === 'error' || categories.status === 'error';

  return (
    <div className="flex flex-col gap-8">
      <header>
        <p className="text-sm text-muted">e-Statement BCA</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Impor transaksi</h1>
        <p className="mt-2 text-sm text-muted">
          Berkas diproses di memori saja. Tidak ada yang disimpan sebelum Anda menekan “Simpan transaksi”.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-danger bg-surface p-5">
          <h2 className="font-semibold text-danger">Gagal mengimpor</h2>
          <p className="mt-1 text-sm text-ink">{error}</p>
        </div>
      )}
      {result && (
        <div role="status" className="rounded-xl border border-line bg-surface p-5 text-sm text-ink">
          {result}
        </div>
      )}

      {supportError ? (
        <StateView
          variant="error"
          title="Gagal memuat akun atau kategori"
          description={accounts.error ?? categories.error ?? undefined}
          actionLabel="Coba lagi"
          onAction={() => {
            accounts.reload();
            categories.reload();
          }}
        />
      ) : (
        <form
          onSubmit={onSubmit}
          className="grid gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
        >
          <SelectField
            label="Akun tujuan"
            value={accountId}
            options={[{ value: '', label: 'Pilih akun' }, ...accountOptions]}
            onChange={(event) => setAccountId(event.target.value)}
            required
          />
          <div className="flex flex-col gap-2">
            <label htmlFor="import-file" className="text-sm font-medium text-ink">
              Berkas PDF
            </label>
            <input
              id="import-file"
              type="file"
              accept="application/pdf,.pdf"
              onChange={onFile}
              className="min-h-11 w-full rounded-lg border border-line bg-surface px-4 py-2 text-sm text-ink"
              required
            />
          </div>
          <TextField
            label="Kata sandi PDF (opsional)"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            hint="Hanya dipakai di memori, tidak disimpan."
            autoComplete="off"
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={parsing} disabled={!file || !accountId}>
              Periksa berkas
            </Button>
            <Button type="button" variant="secondary" loading={parsing} onClick={() => void onSample()}>
              Coba dengan contoh
            </Button>
          </div>
        </form>
      )}

      {!draft && !parsing && !error && (
        <StateView
          variant="empty"
          title="Belum ada berkas untuk ditinjau"
          description="Pilih e-Statement PDF berbasis teks, lalu periksa barisnya sebelum menyimpan. Gunakan contoh fiktif jika ingin mencoba."
        />
      )}
      {parsing && <StateView variant="loading" title="Membaca e-Statement..." />}

      {draft && (
        <div className="flex flex-col gap-6">
          <div className="rounded-xl border border-line bg-surface p-5 text-sm text-ink" role="note">
            <p className="font-semibold">Draft hanya ada di browser ini.</p>
            <p className="mt-1 text-muted">
              Menyegarkan halaman atau menutup tab akan menghapus semua perubahan. Periksa dan simpan sebelum pergi.
            </p>
          </div>

          {draft.warnings.length > 0 && (
            <div role="alert" className="flex flex-col gap-2 rounded-xl border border-danger bg-surface p-5">
              <h2 className="font-semibold text-danger">Periksa kembali sebelum menyimpan</h2>
              {draft.warnings.map((warning, index) => (
                <p key={index} className="text-sm text-ink">
                  <span className="font-medium">{warning.kind === 'reconciliation' ? 'Rekonsiliasi: ' : 'Parsing: '}</span>
                  {warning.message}
                </p>
              ))}
            </div>
          )}
          {draft.unparsedCount > 0 && (
            <p role="alert" className="text-sm font-medium text-danger">
              {draft.unparsedCount} baris tidak dapat dibaca dan tidak ditampilkan. Rekonsiliasi mungkin tidak cocok karenanya.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-5 py-4 text-sm text-ink">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <span>
                Total baris: <strong className="tabular-nums">{draft.rows.length}</strong>
              </span>
              {needsAttentionCount > 0 && (
                <span className="font-semibold text-danger">
                  Perlu perhatian: <span className="tabular-nums">{needsAttentionCount}</span>
                </span>
              )}
              {needsReviewCount > 0 && (
                <span className="font-medium text-ink">
                  Tinjau transfer: <span className="tabular-nums">{needsReviewCount}</span>
                </span>
              )}
            </div>
            {(draft.openingBalance || draft.closingBalance) && (
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-muted">
                {draft.openingBalance && (
                  <span>
                    Saldo awal: <strong className="tabular-nums text-ink">{formatIDR(BigInt(draft.openingBalance))}</strong>
                  </span>
                )}
                {draft.closingBalance && (
                  <span>
                    Saldo akhir: <strong className="tabular-nums text-ink">{formatIDR(BigInt(draft.closingBalance))}</strong>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[72rem] text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th scope="col" className="px-3 py-3">Simpan</th>
                  <th scope="col" className="px-3 py-3">Tanggal</th>
                  <th scope="col" className="px-3 py-3">Keterangan</th>
                  <th scope="col" className="px-3 py-3 text-right">Jumlah</th>
                  <th scope="col" className="px-3 py-3">Jenis</th>
                  <th scope="col" className="px-3 py-3">Kategori</th>
                  <th scope="col" className="px-3 py-3">Akun tujuan</th>
                  <th scope="col" className="px-3 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {draft.rows.map((row, index) => (
                  <tr key={row.clientId} className="border-b border-line align-top last:border-0">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        disabled={!isValidPositiveAmount(row.amount)}
                        aria-label={`Simpan baris ${index + 1}`}
                        onChange={(event) => changeRow(row.clientId, { selected: event.target.checked })}
                        className="size-5 accent-accent"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="date"
                        value={row.date}
                        aria-label={`Tanggal baris ${index + 1}`}
                        onChange={(event) =>
                          changeRow(row.clientId, { date: event.target.value, parsedExistingCount: 0 })
                        }
                        className="min-h-11 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="text"
                        value={row.description}
                        aria-label={`Keterangan baris ${index + 1}`}
                        onChange={(event) =>
                          changeRow(row.clientId, { description: event.target.value, parsedExistingCount: 0 })
                        }
                        className="min-w-48 min-h-11 w-full rounded-lg border border-line bg-surface px-2 text-sm text-ink"
                      />
                      {(row.needsAttention || row.needsReview || row.possibleDuplicate) && (
                        <p className="mt-2 max-w-xs text-xs font-medium text-ink">
                          {row.issue && <span className="block">{row.issue}</span>}
                          {row.needsReview && <span className="block">Transfer e-banking — pilih jenis dan akun tujuan.</span>}
                          {row.possibleDuplicate && <span className="block">Kemungkinan duplikat — tidak dicentang secara default.</span>}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]+"
                        value={row.amount ?? ''}
                        placeholder="—"
                        aria-label={`Jumlah rupiah baris ${index + 1}`}
                        onChange={(event) => {
                          const nextAmount = event.target.value || null;
                          const valid = isValidPositiveAmount(nextAmount);
                          changeRow(row.clientId, {
                            amount: nextAmount,
                            parsedExistingCount: 0,
                            ...(valid ? { needsAttention: false, issue: null } : { selected: false }),
                          });
                        }}
                        className="min-w-32 min-h-11 w-full rounded-lg border border-line bg-surface px-2 text-right tabular-nums text-sm text-ink"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <select
                        value={row.type}
                        aria-label={`Jenis baris ${index + 1}`}
                        onChange={(event) => {
                          const type = event.target.value as Row['type'];
                          changeRow(row.clientId, {
                            type,
                            categoryId: type === row.type ? row.categoryId : null,
                            destinationAccountId: type === 'TRANSFER' ? row.destinationAccountId : null,
                          });
                        }}
                        className="min-h-11 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
                      >
                        {TYPES.map((type) => (
                          <option key={type.value} value={type.value}>{type.label}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3">
                      <select
                        value={row.categoryId ?? ''}
                        disabled={row.type === 'TRANSFER'}
                        aria-label={`Kategori baris ${index + 1}`}
                        onChange={(event) => changeRow(row.clientId, { categoryId: event.target.value || null })}
                        className="min-h-11 max-w-40 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
                      >
                        {categoryOptions(row).map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3">
                      <select
                        value={row.destinationAccountId ?? ''}
                        disabled={row.type !== 'TRANSFER'}
                        aria-label={`Akun tujuan baris ${index + 1}`}
                        onChange={(event) =>
                          changeRow(row.clientId, { destinationAccountId: event.target.value || null })
                        }
                        className="min-h-11 max-w-40 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
                      >
                        <option value="">Pilih akun tujuan</option>
                        {accountOptions
                          .filter((option) => option.value !== row.accountId)
                          .map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                      </select>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Button variant="secondary" className="px-3 py-2 text-xs" onClick={() => removeRow(row.clientId)}>
                        Hapus baris
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {draft.rows.length === 0 ? (
            <StateView variant="empty" title="Semua baris dihapus" description="Periksa berkas lain untuk menambahkan transaksi." />
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              <Button loading={confirming} disabled={selectedCount === 0} onClick={() => void onConfirm()}>
                Simpan {selectedCount} transaksi
              </Button>
              <p className="text-sm text-muted">Baris yang tidak dicentang tidak akan disimpan.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
