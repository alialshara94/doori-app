import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type Me } from '../api';
import { ME_CHANGED, navigate } from '../nav';
import { venuePath, type VenuePage } from '../router';
import { CupIcon } from './CupIcon';
import { Loader } from './Loader';
import { loadSettings, loadStaff, loadStats } from './loaders';

export const MeContext = createContext<Me | null>(null);
export const useMe = (): Me => {
  const me = useContext(MeContext);
  if (!me) throw new Error('useMe outside <RequireAuth>');
  return me;
};

const go = (path: string): void => navigate(path, { replace: true });

/** Where a logged-in user belongs after login. */
export const homeFor = (me: Me, page: VenuePage = 'staff'): string =>
  me.role === 'admin' ? '/admin' : me.venue ? venuePath(me.venue.slug, page) : '/login';

/**
 * Loads the logged-in user. Anonymous visitors go to /login; an owner who opens
 * another venue's link is sent to their own; non-admins cannot open /admin.
 */
export function RequireAuth({
  role,
  slug,
  children,
}: {
  role: 'admin' | 'owner';
  slug?: string;
  children: ReactNode;
}) {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    let cancelled = false;
    const read = () =>
      api.me().then((user) => {
        if (cancelled) return;
        if (user.role !== role || (slug && user.venue?.slug !== slug)) go(homeFor(user));
        else setMe(user);
      });
    read().catch(() => {
      if (!cancelled) go('/login');
    });
    const refresh = () => void read().catch(() => undefined);
    window.addEventListener(ME_CHANGED, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(ME_CHANGED, refresh);
    };
  }, [role, slug]);

  if (!me) return <Loader page />;
  return <MeContext.Provider value={me}>{children}</MeContext.Provider>;
}

/** Sends "/", "/staff", "/stats" to the right place for whoever is logged in. */
export function HomeRedirect({ page }: { page: VenuePage }) {
  useEffect(() => {
    api
      .me()
      .then((me) => go(homeFor(me, page)))
      .catch(() => go('/login'));
  }, [page]);
  return <Loader page />;
}

const TABS: { page: VenuePage; label: string }[] = [
  { page: 'staff', label: 'الكاونتر' },
  { page: 'stats', label: 'الإحصاءات' },
  { page: 'settings', label: 'إعدادات المحل' },
];

/** Venue name, tabs between the three venue pages, and logout. Shown on every venue page. */
export function VenueNav({ current }: { current: VenuePage }) {
  const me = useMe();
  // Fetch the other tabs' code ahead of time, so switching is instant.
  useEffect(() => {
    for (const load of [loadStaff, loadStats, loadSettings]) void load().catch(() => undefined);
  }, []);
  async function logout() {
    await api.logout().catch(() => undefined);
    go('/login');
  }
  return (
    <nav className="venue-nav" aria-label="القائمة">
      <div className="venue-nav__top">
        <strong className="venue-nav__name">
          <CupIcon /> {me.venue?.name}
        </strong>
        <button type="button" className="btn btn--link" onClick={() => void logout()}>
          خروج
        </button>
      </div>
      <div className="venue-nav__tabs">
        {TABS.map((t) => (
          <a
            key={t.page}
            href={venuePath(me.venue!.slug, t.page)}
            className={`tab${t.page === current ? ' tab--on' : ''}`}
            aria-current={t.page === current ? 'page' : undefined}
          >
            {t.label}
          </a>
        ))}
      </div>
    </nav>
  );
}
