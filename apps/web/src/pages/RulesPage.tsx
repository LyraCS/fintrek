import { useState, type FormEvent } from 'react';
import { Button } from '../components/Button.js';
import { SelectField } from '../components/SelectField.js';
import { StateView } from '../components/StateView.js';
import { TextField } from '../components/TextField.js';
import { api, errorMessage, type Category, type KeywordRule } from '../lib/api.js';
import { useList } from '../lib/useList.js';

export function RulesPage() {
  const { status, items, error, reload } = useList<KeywordRule>('/rules');
  const categories = useList<Category>('/categories?limit=100');
  const [keyword, setKeyword] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const options = categories.items.map((item) => ({ value: item.id, label: item.name }));

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await api('/rules', { method: 'POST', body: JSON.stringify({ keyword, categoryId }) });
      setKeyword('');
      setCategoryId('');
      reload();
    } catch (failure) {
      setFormError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string, label: string) => {
    if (!window.confirm(`Hapus aturan ${label}?`)) return;
    setFormError(null);
    try {
      await api(`/rules/${id}`, { method: 'DELETE' });
      reload();
    } catch (failure) {
      setFormError(errorMessage(failure));
    }
  };

  const categoryName = (id: string) => categories.items.find((item) => item.id === id)?.name ?? '—';

  return (
    <div className="flex flex-col gap-8">
      <header>
        <p className="text-sm text-muted">Pengaturan</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Kata kunci</h1>
        <p className="mt-2 text-sm text-muted">Kata kunci yang cocok akan diberi kategori saat mengimpor e-Statement.</p>
      </header>

      {categories.status === 'error' ? (
        <StateView variant="error" title="Gagal memuat kategori" description={categories.error ?? undefined} actionLabel="Coba lagi" onAction={categories.reload} />
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <TextField label="Kata kunci" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="mis. KOPI" required />
          <SelectField label="Kategori" value={categoryId} options={[{ value: '', label: 'Pilih kategori' }, ...options]} onChange={(event) => setCategoryId(event.target.value)} required disabled={categories.status !== 'ready'} />
          <Button type="submit" loading={busy} disabled={!categoryId}>Tambah aturan</Button>
          {formError && <p role="alert" className="text-sm font-medium text-danger sm:col-span-3">{formError}</p>}
        </form>
      )}

      {status === 'loading' && <StateView variant="loading" title="Memuat aturan..." />}
      {status === 'error' && (
        <StateView variant="error" title="Gagal memuat aturan" description={error ?? undefined} actionLabel="Coba lagi" onAction={reload} />
      )}
      {status === 'ready' && items.length === 0 && (
        <StateView variant="empty" title="Belum ada aturan" description="Tambahkan kata kunci agar transaksi hasil impor otomatis dikategorikan." />
      )}
      {status === 'ready' && items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th scope="col" className="px-5 py-3">Kata kunci</th>
                <th scope="col" className="px-5 py-3">Kategori</th>
                <th scope="col" className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-4 font-medium">{item.keyword}</td>
                  <td className="px-5 py-4 text-muted">{categoryName(item.categoryId)}</td>
                  <td className="px-5 py-4 text-right">
                    <Button variant="secondary" className="px-3 py-2 text-xs" onClick={() => void onDelete(item.id, item.keyword)}>Hapus</Button>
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
