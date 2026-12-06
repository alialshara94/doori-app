import { lazy, Suspense } from 'react';
import { CustomerPage } from './pages/CustomerPage';
import { matchRoute } from './router';

// Staff code (QR + socket client) is split out so the customer page stays light.
const StaffPage = lazy(() => import('./pages/StaffPage'));
const StatsPage = lazy(() => import('./pages/StatsPage'));

export function App({ pathname = window.location.pathname }: { pathname?: string }) {
  const route = matchRoute(pathname);
  switch (route.name) {
    case 'customer':
      return <CustomerPage token={route.token} />;
    case 'staff':
      return (
        <Suspense fallback={<p className="page muted">جارٍ التحميل…</p>}>
          <StaffPage />
        </Suspense>
      );
    case 'stats':
      return (
        <Suspense fallback={<p className="page muted">جارٍ التحميل…</p>}>
          <StatsPage />
        </Suspense>
      );
    default:
      return (
        <main className="page page--customer">
          <h1>الصفحة غير موجودة</h1>
          <p className="muted">امسح رمز QR من الكاونتر.</p>
        </main>
      );
  }
}
