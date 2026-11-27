import { Link } from 'react-router-dom';
import { StateView } from '../components/StateView.js';

export function NotFoundPage() {
  return (
    <StateView
      variant="empty"
      title="Halaman tidak ditemukan"
      description="Tautan mungkin salah atau halaman ini belum tersedia."
    >
      <Link to="/" className="text-sm font-medium text-accent underline">
        Kembali ke ringkasan
      </Link>
    </StateView>
  );
}
