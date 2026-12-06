import { CustomerPage } from './pages/CustomerPage';
import { StaffPage } from './pages/StaffPage';
import { matchRoute } from './router';

export function App({ pathname = window.location.pathname }: { pathname?: string }) {
  const route = matchRoute(pathname);
  switch (route.name) {
    case 'customer':
      return <CustomerPage token={route.token} />;
    case 'staff':
      return <StaffPage />;
    default:
      return (
        <main className="page page--customer">
          <h1>الصفحة غير موجودة</h1>
          <p className="muted">امسح رمز QR من الكاونتر.</p>
        </main>
      );
  }
}
