import { useState, type FormEvent } from 'react';
import { Button } from '../components/Button.js';
import { SelectField } from '../components/SelectField.js';
import { StateView } from '../components/StateView.js';
import { TextField } from '../components/TextField.js';
import { api, errorMessage, type Account } from '../lib/api.js';
import { useList } from '../lib/useList.js';

const TYPES = [
  { value: 'BANK', label: 'Bank' },
  { value: 'EWALLET', label: 'Dompet digital' },
  { value: 'CASH', label: 'Tunai' },
] as const;

export function AccountsPage() {
  const { status, items, error, reload } = useList<Account>('/accounts');
  const [name, setName] = useState('');
  const [type, setType] = useState<(typeof TYPES)[number]['value']>('BANK');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await api('/accounts', { method: 'POST', body: JSON.stringify({ name, type }) });
      setName('');
      reload();
    } catch (failure) {
      setFormError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string, label: string) => {
    if (!window.confirm(`Hapus akun ${label}?`)) return;
    setFormError(null);
    try {
      await api(`/accounts/${id}`, { method: 'DELETE' });
      reload();
    } catch (failure) {
      setFormError(errorMessage(failure));
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <header>
        <p className="text-sm text-muted">Pengaturan</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Akun</h1>
      </header>

      <form onSubmit={onSubmit} className="grid gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <TextField label="Nama akun" value={name} onChange={(event) => setName(event.target.value)} required />
        <SelectField label="Jenis" value={type} options={TYPES} onChange={(event) => setType(event.target.value as typeof type)} />
        <Button type="submit" loading={busy}>Tambah akun</Button>
        {formError && <p role="alert" className="text-sm font-medium text-danger sm:col-span-3">{formError}</p>}
      </form>

      {status === 'loading' && <StateView variant="loading" title="Memuat akun..." />}
      {status === 'error' && (
        <StateView variant="error" title="Gagal memuat akun" description={error ?? undefined} actionLabel="Coba lagi" onAction={reload} />
      )}
      {status === 'ready' && items.length === 0 && (
        <StateView variant="empty" title="Belum ada akun" description="Tambahkan akun pertama untuk mencatat transaksi." />
      )}
      {status === 'ready' && items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr><th scope="col" className="px-5 py-3">Nama</th><th scope="col" className="px-5 py-3">Jenis</th><th scope="col" className="px-5 py-3 text-right">Aksi</th></tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-4 font-medium">{item.name}</td>
                  <td className="px-5 py-4 text-muted">{TYPES.find((entry) => entry.value === item.type)?.label}</td>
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
