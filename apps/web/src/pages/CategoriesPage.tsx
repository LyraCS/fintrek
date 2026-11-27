import { useState, type FormEvent } from 'react';
import { Button } from '../components/Button.js';
import { SelectField } from '../components/SelectField.js';
import { StateView } from '../components/StateView.js';
import { TextField } from '../components/TextField.js';
import { api, errorMessage, type Category } from '../lib/api.js';
import { useList } from '../lib/useList.js';

const KINDS = [
  { value: 'EXPENSE', label: 'Pengeluaran' },
  { value: 'INCOME', label: 'Pemasukan' },
] as const;

export function CategoriesPage() {
  const { status, items, error, reload } = useList<Category>('/categories?limit=100');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>('EXPENSE');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await api('/categories', { method: 'POST', body: JSON.stringify({ name, kind }) });
      setName('');
      reload();
    } catch (failure) {
      setFormError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string, label: string) => {
    if (!window.confirm(`Hapus kategori ${label}?`)) return;
    setFormError(null);
    try {
      await api(`/categories/${id}`, { method: 'DELETE' });
      reload();
    } catch (failure) {
      setFormError(errorMessage(failure));
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <header>
        <p className="text-sm text-muted">Pengaturan</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Kategori</h1>
      </header>

      <form onSubmit={onSubmit} className="grid gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <TextField label="Nama kategori" value={name} onChange={(event) => setName(event.target.value)} required />
        <SelectField label="Jenis" value={kind} options={KINDS} onChange={(event) => setKind(event.target.value as typeof kind)} />
        <Button type="submit" loading={busy}>Tambah kategori</Button>
        {formError && <p role="alert" className="text-sm font-medium text-danger sm:col-span-3">{formError}</p>}
      </form>

      {status === 'loading' && <StateView variant="loading" title="Memuat kategori..." />}
      {status === 'error' && (
        <StateView variant="error" title="Gagal memuat kategori" description={error ?? undefined} actionLabel="Coba lagi" onAction={reload} />
      )}
      {status === 'ready' && items.length === 0 && (
        <StateView variant="empty" title="Belum ada kategori" description="Tambahkan kategori untuk mengelompokkan transaksi." />
      )}
      {status === 'ready' && items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th scope="col" className="px-5 py-3">Nama</th>
                <th scope="col" className="px-5 py-3">Jenis</th>
                <th scope="col" className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-4 font-medium">
                    {item.name}
                    {item.isDefault && <span className="ml-2 text-xs font-normal text-muted">(bawaan)</span>}
                  </td>
                  <td className="px-5 py-4 text-muted">{KINDS.find((entry) => entry.value === item.kind)?.label}</td>
                  <td className="px-5 py-4 text-right">
                    <Button variant="secondary" className="px-3 py-2 text-xs" onClick={() => void onDelete(item.id, item.name)}>Hapus</Button>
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
