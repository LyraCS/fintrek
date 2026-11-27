import { useState, type FormEvent } from 'react';
import { Amount } from '../components/Amount.js';
import { Button } from '../components/Button.js';
import { SelectField } from '../components/SelectField.js';
import { StateView } from '../components/StateView.js';
import { TextField } from '../components/TextField.js';
import { api, errorMessage, type Account, type Category, type Transaction } from '../lib/api.js';
import { useList } from '../lib/useList.js';

const TYPES = [
  { value: 'EXPENSE', label: 'Pengeluaran' },
  { value: 'INCOME', label: 'Pemasukan' },
  { value: 'TRANSFER', label: 'Transfer' },
] as const;
type Type = (typeof TYPES)[number]['value'];

export function TransactionsPage() {
  const { status, items, error, reload } = useList<Transaction>('/transactions');
  const accounts = useList<Account>('/accounts?limit=100');
  const categories = useList<Category>('/categories?limit=100');

  const [type, setType] = useState<Type>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [accountId, setAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const accountOptions = accounts.items.map((item) => ({ value: item.id, label: item.name }));
  const categoryOptions = categories.items
    .filter((item) => item.kind === type)
    .map((item) => ({ value: item.id, label: item.name }));

  const changeType = (next: Type) => {
    setType(next);
    setCategoryId('');
    setDestinationAccountId('');
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await api('/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type,
          amount,
          date,
          description,
          accountId,
          ...(type === 'TRANSFER'
            ? { destinationAccountId }
            : { destinationAccountId: null, categoryId: categoryId || null }),
        }),
      });
      setAmount('');
      setDate('');
      setDescription('');
      setCategoryId('');
      setDestinationAccountId('');
      reload();
    } catch (failure) {
      setFormError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string) => {
    if (!window.confirm('Hapus transaksi ini?')) return;
    setFormError(null);
    try {
      await api(`/transactions/${id}`, { method: 'DELETE' });
      reload();
    } catch (failure) {
      setFormError(errorMessage(failure));
    }
  };

  const accountName = (id: string | null) =>
    id ? (accounts.items.find((item) => item.id === id)?.name ?? '—') : null;

  const readyToCreate = accounts.status === 'ready' && accounts.items.length > 0;

  return (
    <div className="flex flex-col gap-8">
      <header>
        <p className="text-sm text-muted">Catatan harian</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Transaksi</h1>
        <p className="mt-2 text-sm text-muted">Transfer dicatat sebagai satu baris dan tidak dihitung sebagai pemasukan atau pengeluaran.</p>
      </header>

      {accounts.status === 'error' || categories.status === 'error' ? (
        <StateView
          variant="error"
          title="Gagal memuat data pendukung"
          description={accounts.error ?? categories.error ?? undefined}
          actionLabel="Coba lagi"
          onAction={() => {
            accounts.reload();
            categories.reload();
          }}
        />
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-2 lg:grid-cols-3">
          <SelectField label="Jenis" value={type} options={TYPES} onChange={(event) => changeType(event.target.value as Type)} />
          <TextField
            label="Jumlah (rupiah)"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="numeric"
            pattern="[0-9]+"
            placeholder="25000"
            required
          />
          <TextField label="Tanggal" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
          <TextField label="Keterangan" value={description} onChange={(event) => setDescription(event.target.value)} className="sm:col-span-2" required />
          <SelectField
            label={type === 'TRANSFER' ? 'Akun asal' : 'Akun'}
            value={accountId}
            options={[{ value: '', label: 'Pilih akun' }, ...accountOptions]}
            onChange={(event) => setAccountId(event.target.value)}
            required
          />
          {type === 'TRANSFER' ? (
            <SelectField
              label="Akun tujuan"
              value={destinationAccountId}
              options={[
                { value: '', label: 'Pilih akun tujuan' },
                ...accountOptions.filter((option) => option.value !== accountId),
              ]}
              onChange={(event) => setDestinationAccountId(event.target.value)}
              required
            />
          ) : (
            <SelectField
              label="Kategori"
              value={categoryId}
              options={[{ value: '', label: 'Pilih kategori' }, ...categoryOptions]}
              onChange={(event) => setCategoryId(event.target.value)}
            />
          )}
          <div className="flex flex-col justify-end gap-2">
            <Button type="submit" loading={busy} disabled={!readyToCreate}>Tambah transaksi</Button>
            {!readyToCreate && <p className="text-sm text-muted">Tambahkan akun terlebih dahulu.</p>}
          </div>
          {formError && <p role="alert" className="text-sm font-medium text-danger sm:col-span-2 lg:col-span-3">{formError}</p>}
        </form>
      )}

      {status === 'loading' && <StateView variant="loading" title="Memuat transaksi..." />}
      {status === 'error' && (
        <StateView variant="error" title="Gagal memuat transaksi" description={error ?? undefined} actionLabel="Coba lagi" onAction={reload} />
      )}
      {status === 'ready' && items.length === 0 && (
        <StateView
          variant="empty"
          title="Belum ada transaksi"
          description={
            readyToCreate
              ? 'Tambahkan transaksi lewat formulir di atas atau impor e-Statement BCA.'
              : 'Buat akun terlebih dahulu sebelum mencatat transaksi.'
          }
          actionLabel={readyToCreate ? 'Impor e-Statement' : 'Tambah akun'}
          actionTo={readyToCreate ? '/imports' : '/accounts'}
        />
      )}
      {status === 'ready' && items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th scope="col" className="px-5 py-3">Tanggal</th>
                <th scope="col" className="px-5 py-3">Keterangan</th>
                <th scope="col" className="px-5 py-3">Akun</th>
                <th scope="col" className="px-5 py-3">Kategori</th>
                <th scope="col" className="px-5 py-3 text-right">Jumlah</th>
                <th scope="col" className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-line last:border-0">
                  <td className="whitespace-nowrap px-5 py-4 text-muted">{item.date}</td>
                  <td className="px-5 py-4 font-medium">
                    {item.description}
                    {item.possibleDuplicate && <span className="ml-2 text-xs font-normal text-muted">(kemungkinan duplikat)</span>}
                  </td>
                  <td className="px-5 py-4 text-muted">
                    {accountName(item.accountId)}
                    {item.destinationAccountId && ` → ${accountName(item.destinationAccountId)}`}
                  </td>
                  <td className="px-5 py-4 text-muted">{item.categoryId ? (categories.items.find((c) => c.id === item.categoryId)?.name ?? '—') : '—'}</td>
                  <td className="px-5 py-4"><Amount value={BigInt(item.amount)} kind={item.type} /></td>
                  <td className="px-5 py-4 text-right">
                    <Button variant="secondary" className="px-3 py-2 text-xs" onClick={() => void onDelete(item.id)}>Hapus</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
