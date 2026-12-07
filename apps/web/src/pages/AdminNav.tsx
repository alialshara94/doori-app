import '../styles/billing.css';

export function AdminNav({ current }: { current: 'venues' | 'subscriptions' }) {
  const tab = (key: typeof current, href: string, label: string) => (
    <a href={href} className={`tab${current === key ? ' tab--on' : ''}`} aria-current={current === key ? 'page' : undefined}>
      {label}
    </a>
  );
  return (
    <nav className="venue-nav__tabs" aria-label="القائمة">
      {tab('venues', '/admin', 'الطلبات والجهات')}
      {tab('subscriptions', '/admin/subscriptions', 'الاشتراكات')}
    </nav>
  );
}
