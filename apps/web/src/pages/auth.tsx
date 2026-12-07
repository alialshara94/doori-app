import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type Me } from '../api';
import { ME_CHANGED, navigate } from '../nav';
import { venuePath, type VenuePage } from '../router';
import { CupIcon } from './CupIcon';
import { Icon, type IconName } from './Icon';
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

const TABS: { page: VenuePage; label: string; icon: IconName }[] = [
  { page: 'staff', label: 'الكاونتر', icon: 'counter' },
  { page: 'stats', label: 'الإحصاءات', icon: 'chart' },
  { page: 'settings', label: 'إعدادات المحل', icon: 'settings' },
];

/** The top of every venue page: venue name, page extras (children), logout and the tabs. */
export function VenueNav({ current, children }: { current: VenuePage; children?: ReactNode }) {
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
    <header className="venue-nav">
      <div className="appbar">
        <span className="appbar__avatar">
          <CupIcon size="1.5rem" />
        </span>
        <div className="appbar__title">
          <strong className="venue-nav__name">{me.venue?.name}</strong>
          <img src="/doori-horizontal-color.svg" alt="دوري" height={16} />
        </div>
        {children}
        <button type="button" className="iconbtn" onClick={() => void logout()} aria-label="خروج" title="خروج">
          <Icon name="logout" />
        </button>
      </div>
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
    </header>
  );
}
