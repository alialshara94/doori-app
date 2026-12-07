import { lazy, startTransition, Suspense, useEffect, useState, type ReactNode } from 'react';
import { internalPath, navigate, NAVIGATE } from './nav';
import { CustomerPage } from './pages/CustomerPage';
import { HomeRedirect, RequireAuth } from './pages/auth';
import { Loader } from './pages/Loader';
import { loadAdmin, loadLogin, loadRequestAccess, loadSettings, loadStaff, loadStats } from './pages/loaders';
import { matchRoute } from './router';

const StaffPage = lazy(loadStaff);
const StatsPage = lazy(loadStats);
const SettingsPage = lazy(loadSettings);
const LoginPage = lazy(loadLogin);
const RequestAccessPage = lazy(loadRequestAccess);
const AdminPage = lazy(loadAdmin);

const Lazy = ({ children }: { children: ReactNode }) => <Suspense fallback={<Loader page />}>{children}</Suspense>;

/** The current path, kept in step with in-app navigation and the back button. */
function usePathname(initial: string): string {
  const [pathname, setPathname] = useState(initial);
  useEffect(() => {
    // A transition keeps the old page on screen until the next one is ready.
    const update = () => startTransition(() => setPathname(window.location.pathname));
    const onClick = (e: MouseEvent) => {
      const path = internalPath(e);
      if (!path) return;
      e.preventDefault();
      if (path !== window.location.pathname) navigate(path);
    };
    window.addEventListener('popstate', update);
    window.addEventListener(NAVIGATE, update);
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener(NAVIGATE, update);
      document.removeEventListener('click', onClick);
    };
  }, []);
  return pathname;
}

export function App({ pathname: initial = window.location.pathname }: { pathname?: string }) {
  const route = matchRoute(usePathname(initial));
  switch (route.name) {
    case 'customer':
      return <CustomerPage token={route.token} />;
    case 'venue': {
      const Page = route.page === 'staff' ? StaffPage : route.page === 'stats' ? StatsPage : SettingsPage;
      return (
        <RequireAuth key={route.slug} role="owner" slug={route.slug}>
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
        <RequireAuth key="admin" role="admin">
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
