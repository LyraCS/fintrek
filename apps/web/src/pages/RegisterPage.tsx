import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/Button.js';
import { TextField } from '../components/TextField.js';
import { authErrorMessage } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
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
      await register(email, password);
      navigate('/', { replace: true });
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight">Daftar</h1>
      <p className="mt-2 text-sm text-muted">Mulai mencatat keuangan dengan e-Statement BCA.</p>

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
            autoComplete="new-password"
            required
            minLength={8}
            hint="Minimal 8 karakter."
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
          Buat akun
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted">
        Sudah punya akun?{' '}
        <Link to="/login" className="font-medium text-accent underline">
          Masuk
        </Link>
      </p>
    </div>
  );
}
