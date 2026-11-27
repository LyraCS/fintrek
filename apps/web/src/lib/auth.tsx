import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, authErrorMessage, parseAuthUser, type AuthUser } from './api.js';

type Status = 'loading' | 'ready' | 'error';

type AuthContextValue = {
  status: Status;
  user: AuthUser | null;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  retry: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    api<AuthUser>('/auth/me')
      .then((me) => {
        if (!active) return;
        setUser(parseAuthUser(me));
        setError(null);
        setStatus('ready');
      })
      .catch((failure: unknown) => {
        if (!active) return;
        if (failure instanceof ApiError && failure.status === 401) {
          setUser(null);
          setError(null);
          setStatus('ready');
          return;
        }
        setError(authErrorMessage(failure));
        setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const submit = async (path: string, email: string, password: string) => {
    const response = await api<unknown>(path, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(parseAuthUser(response));
    setError(null);
    setStatus('ready');
  };

  const value: AuthContextValue = {
    status,
    user,
    error,
    login: (email, password) => submit('/auth/login', email, password),
    register: (email, password) => submit('/auth/register', email, password),
    logout: async () => {
      try {
        await api('/auth/logout', { method: 'POST' });
        setUser(null);
      } catch (failure) {
        setError(authErrorMessage(failure));
        setStatus('error');
        throw failure;
      }
    },
    retry: () => setAttempt((current) => current + 1),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
