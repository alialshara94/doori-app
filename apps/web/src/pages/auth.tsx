import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, type Me } from '../api';
import { ME_CHANGED, navigate } from '../nav';
import { venuePath, type VenuePage } from '../router';
import { CupIcon } from './CupIcon';
import { Icon, type IconName } from './Icon';
import { Loader } from './Loader';
import { loadSettings, loadStaff, loadStats, loadTeam } from './loaders';

export const MeContext = createContext<Me | null>(null);
export const useMe = (): Me => {
  const me = useContext(MeContext);
  if (!me) throw new Error('useMe outside <RequireAuth>');
  return me;
};

const go = (path: string): void => navigate(path, { replace: true });

/** Where a logged-in user belongs after login. A cashier only has the counter. */
export const homeFor = (me: Me, page: VenuePage = 'staff'): string =>
  me.role === 'admin' ? '/admin' : me.venue ? venuePath(me.venue.slug, me.role === 'cashier' ? 'staff' : page) : '/login';

/** staff = the counter (manager or cashier), owner = manager only. */
export type Allow = 'admin' | 'owner' | 'staff';

const allowed = (me: Me, allow: Allow, slug?: string): boolean =>
  (allow === 'staff' ? me.role === 'owner' || me.role === 'cashier' : me.role === allow) && (!slug || me.venue?.slug === slug);

function Offline() {
  return (
    <main className="page page--customer">
      <p role="alert">تعذّر الاتصال بالخادم.</p>
      <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
        حاول مرة ثانية
      </button>
    </main>
  );
}

/**
 * Loads the logged-in user. Anonymous visitors go to /login; anyone on a page that is not
 * theirs is sent home. A server outage shows a retry button and does not sign anyone out.
 */
export function RequireAuth({ allow, slug, children }: { allow: Allow; slug?: string; children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const read = () =>
      api.me().then((user) => {
        if (!cancelled) setMe(user);
      });
    read().catch((err: unknown) => {
      if (cancelled) return;
      if (err instanceof ApiError && err.status === 401) go('/login');
      else setOffline(true);
    });
    const refresh = () => void read().catch(() => undefined);
    window.addEventListener(ME_CHANGED, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(ME_CHANGED, refresh);
    };
  }, [slug]);

  // Separate from loading, so switching tabs does not ask the server who this is again.
  const wrongPage = me !== null && !allowed(me, allow, slug);
  useEffect(() => {
    if (wrongPage) go(homeFor(me!));
  }, [wrongPage, me]);

  if (offline && !me) return <Offline />;
  // Checked on every render: switching page must not show it before the redirect happens.
  if (!me || wrongPage) return <Loader page />;
  return <MeContext.Provider value={me}>{children}</MeContext.Provider>;
}

/** Sends "/", "/staff", "/stats" to the right place for whoever is logged in. */
export function HomeRedirect({ page }: { page: VenuePage }) {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    api
      .me()
      .then((me) => go(homeFor(me, page)))
      .catch((err: unknown) => (err instanceof ApiError && err.status === 401 ? go('/login') : setOffline(true)));
  }, [page]);
  return offline ? <Offline /> : <Loader page />;
}

const TABS: { page: VenuePage; label: string; icon: IconName }[] = [
  { page: 'staff', label: 'الكاونتر', icon: 'counter' },
  { page: 'stats', label: 'الإحصاءات', icon: 'chart' },
  { page: 'team', label: 'الفريق', icon: 'team' },
  { page: 'settings', label: 'إعدادات المحل', icon: 'settings' },
];

/** The top of every venue page: venue name, page extras (children), logout and the tabs. */
export function VenueNav({ current, children }: { current: VenuePage; children?: ReactNode }) {
  const me = useMe();
  const manager = me.role === 'owner';
  // Fetch the other tabs' code ahead of time, so switching is instant.
  useEffect(() => {
    if (!manager) return;
    for (const load of [loadStaff, loadStats, loadTeam, loadSettings]) void load().catch(() => undefined);
  }, [manager]);
  async function logout() {
    await api.logout().catch(() => undefined);
    go('/login');
  }
  return (
    <header className="venue-nav">
      <div className="appbar">
        <span className="appbar__avatar">
          <CupIcon size="1.5rem" />
        </span>
        <div className="appbar__title">
          <strong className="venue-nav__name">{me.venue?.name}</strong>
          {me.role === 'cashier' ? (
            <small className="appbar__who">
              {me.name} · {me.branch?.name}
            </small>
          ) : (
            <img src="/doori-horizontal-color.svg" alt="دوري" height={16} />
          )}
        </div>
        {children}
        <button type="button" className="iconbtn" onClick={() => void logout()} aria-label="خروج" title="خروج">
          <Icon name="logout" />
        </button>
      </div>
      {manager && (
      <nav className="venue-nav__tabs" aria-label="القائمة">
        {TABS.map((t) => (
          <a
            key={t.page}
            href={venuePath(me.venue!.slug, t.page)}
            className={`tab${t.page === current ? ' tab--on' : ''}`}
            aria-current={t.page === current ? 'page' : undefined}
          >
            <Icon name={t.icon} />
            {t.label}
          </a>
        ))}
      </nav>
      )}
    </header>
  );
}
