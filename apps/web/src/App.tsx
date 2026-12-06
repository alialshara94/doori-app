import { lazy, Suspense, type ReactNode } from 'react';
import { CustomerPage } from './pages/CustomerPage';
import { HomeRedirect, RequireAuth } from './pages/auth';
import { matchRoute } from './router';

// Everything except the customer page is split out so the customer page stays light.
const StaffPage = lazy(() => import('./pages/StaffPage'));
const StatsPage = lazy(() => import('./pages/StatsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RequestAccessPage = lazy(() => import('./pages/RequestAccessPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));

const Lazy = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={<p className="page muted">جارٍ التحميل…</p>}>{children}</Suspense>
);

export function App({ pathname = window.location.pathname }: { pathname?: string }) {
  const route = matchRoute(pathname);
  switch (route.name) {
    case 'customer':
      return <CustomerPage token={route.token} />;
    case 'venue': {
      const Page = route.page === 'staff' ? StaffPage : route.page === 'stats' ? StatsPage : SettingsPage;
      return (
        <RequireAuth role="owner" slug={route.slug}>
          <Lazy>
            <Page />
          </Lazy>
        </RequireAuth>
      );
    }
    case 'login':
      return (
        <Lazy>
          <LoginPage />
        </Lazy>
      );
    case 'request-access':
      return (
        <Lazy>
          <RequestAccessPage />
        </Lazy>
      );
    case 'admin':
      return (
        <RequireAuth role="admin">
          <Lazy>
            <AdminPage />
          </Lazy>
        </RequireAuth>
      );
    case 'home':
      return <HomeRedirect page={route.page} />;
    default:
      return (
        <main className="page page--customer">
          <h1>الصفحة غير موجودة</h1>
          <p className="muted">امسح رمز QR من الكاونتر.</p>
        </main>
      );
  }
}
