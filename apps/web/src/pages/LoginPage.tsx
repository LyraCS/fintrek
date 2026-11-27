import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/Button.js';
import { TextField } from '../components/TextField.js';
import { authErrorMessage } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';

type LocationState = { from?: { pathname?: string } };

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      const from = (location.state as LocationState | null)?.from?.pathname ?? '/';
      navigate(from, { replace: true });
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight">Masuk</h1>
      <p className="mt-2 text-sm text-muted">Kelola keuanganmu dalam satu tempat.</p>

      <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-5">
        {error && (
          <div ref={errorRef} tabIndex={-1} role="alert" className="rounded-lg border border-danger bg-surface p-4 text-sm font-medium text-danger">
            {error}
          </div>
        )}
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <div className="relative">
          <TextField
            label="Kata sandi"
            type={showPassword ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            required
            className="pr-24"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            type="button"
            onClick={() => setShowPassword((current) => !current)}
            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            className="absolute right-3 top-9 min-h-11 cursor-pointer text-sm font-medium text-accent underline"
          >
            {showPassword ? 'Sembunyikan' : 'Tampilkan'}
          </button>
        </div>
        <Button type="submit" loading={submitting}>
          Masuk
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted">
        Belum punya akun?{' '}
        <Link to="/register" className="font-medium text-accent underline">
          Daftar
        </Link>
      </p>
    </div>
  );
}
