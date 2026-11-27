import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.js';
import { Button } from './Button.js';

const LINKS = [
  { to: '/', label: 'Ringkasan', end: true },
  { to: '/imports', label: 'Impor' },
  { to: '/transactions', label: 'Transaksi' },
  { to: '/budgets', label: 'Anggaran' },
  { to: '/accounts', label: 'Akun' },
  { to: '/categories', label: 'Kategori' },
  { to: '/rules', label: 'Kata kunci' },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.focus();
  }, [location.pathname]);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium ${isActive ? 'text-accent underline underline-offset-4' : 'text-muted hover:text-ink'}`;

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch {
      // AuthProvider now shows the retryable error state.
    }
  };

  return (
    <div className="min-h-dvh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-ink"
      >
        Lewati ke konten utama
      </a>

      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <NavLink to={user ? '/' : '/login'} className="text-lg font-semibold tracking-tight text-ink">
            Fintrack
          </NavLink>
          <nav aria-label="Navigasi utama" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {user &&
              LINKS.map((link) => (
                <NavLink key={link.to} to={link.to} end={link.end} className={navClass}>
                  {link.label}
                </NavLink>
              ))}
            {user ? (
              <Button
                variant="secondary"
                className="px-4 py-2 text-xs"
                onClick={() => {
                  void handleLogout();
                }}
              >
                Keluar
              </Button>
            ) : (
              <>
                <NavLink to="/login" className={navClass}>
                  Masuk
                </NavLink>
                <NavLink to="/register" className={navClass}>
                  Daftar
                </NavLink>
              </>
            )}
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 sm:py-12"
      >
        <Outlet />
      </main>
    </div>
  );
}
