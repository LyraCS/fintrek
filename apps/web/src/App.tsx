import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/AppShell.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { StateView } from './components/StateView.js';
import { AuthProvider, useAuth } from './lib/auth.js';
import { AccountsPage } from './pages/AccountsPage.js';
import { BudgetsPage } from './pages/BudgetsPage.js';
import { CategoriesPage } from './pages/CategoriesPage.js';
import { ImportsPage } from './pages/ImportsPage.js';
import { LoginPage } from './pages/LoginPage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';
import { RegisterPage } from './pages/RegisterPage.js';
import { RulesPage } from './pages/RulesPage.js';
import { TransactionsPage } from './pages/TransactionsPage.js';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage.js').then((module) => ({ default: module.DashboardPage })),
);

function RequireAuth() {
  const { status, user, error, retry } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <StateView variant="loading" title="Memuat sesi..." />;
  }
  if (status === 'error') {
    return (
      <StateView
        variant="error"
        title="Gagal memuat sesi"
        description={error ?? 'Coba lagi dalam beberapa saat.'}
        actionLabel="Coba lagi"
        onAction={retry}
      />
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

export function App() {
  return (
    <AuthProvider>
      <ErrorBoundary>
        <Suspense fallback={<StateView variant="loading" title="Memuat halaman..." />}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route element={<RequireAuth />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/imports" element={<ImportsPage />} />
                <Route path="/transactions" element={<TransactionsPage />} />
                <Route path="/budgets" element={<BudgetsPage />} />
                <Route path="/accounts" element={<AccountsPage />} />
                <Route path="/categories" element={<CategoriesPage />} />
                <Route path="/rules" element={<RulesPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </AuthProvider>
  );
}
