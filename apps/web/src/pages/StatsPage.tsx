import { useMe, VenueNav } from './auth';
import { BranchPicker, useBranches } from './branches';
import { Icon } from './Icon';
import { Loader } from './Loader';
import { useCallback, useEffect, useState } from 'react';
import { api, type ChannelStat, type DeviceKey, type Stats } from '../api';
import '../styles/cards.css';
import '../styles/stats.css';
import '../styles/billing.css';
import '../styles/forms.css';
import { DEVICE_LABEL, pct, REACH_VERDICT, SCAN_VERDICT, seconds, VERDICT_TEXT, type Verdict } from './statsFormat';

const REFRESH_MS = 10_000;
const DEVICES: DeviceKey[] = ['ios', 'android', 'huawei', 'other'];

function Chip({ verdict }: { verdict: Verdict }) {
  return <span className={`chip chip--${verdict}`}>{VERDICT_TEXT[verdict]}</span>;
}

/** A thin bar that grows from the right (RTL). */
function Bar({ value }: { value: number | null }) {
  return (
    <div className="bar" aria-hidden="true">
      <div className="bar__fill" style={{ width: `${Math.round((value ?? 0) * 100)}%` }} />
    </div>
  );
}

function Channel({ title, stat }: { title: string; stat: ChannelStat }) {
  return (
    <div className="channel">
      <div className="channel__head">
        <span>{title}</span>
        <strong>{pct(stat.rate)}</strong>
      </div>
      <Bar value={stat.rate} />
      <small className="muted">
        {stat.attempts === 0 ? 'لا بيانات بعد' : `${stat.delivered} من ${stat.attempts} · ${seconds(stat.avgLatencyMs)}`}
      </small>
    </div>
  );
}

export default function StatsPage() {
  const me = useMe();
  const { branches } = useBranches(me);
  /** '' = all branches */
  const [branchId, setBranchId] = useState('');
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    api
      .stats(branchId || undefined)
      .then((s) => {
        setStats(s);
        setError(false);
      })
      .catch(() => setError(true));
  }, [branchId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const f = stats?.funnel;
  const steps = f
    ? [
        { label: 'الطلبات', value: f.orders },
        { label: 'مسحوا الـ QR', value: f.scanned },
        { label: 'فعّلوا التنبيه', value: f.enabled },
        { label: 'وصلهم التنبيه', value: f.delivered },
      ]
    : [];
  const top = Math.max(1, f?.orders ?? 1);
  const empty = f !== undefined && f.orders === 0;

  return (
    <main className="stats" dir="rtl" lang="ar">
      <VenueNav current="stats" />

      <div className="page-title page-title--row">
        <div>
          <h1>إحصاءات التجربة</h1>
          <p className="muted">هل يوصل التنبيه للزبون؟</p>
        </div>
        <div className="stats__actions">
          <button type="button" className="btn" onClick={load}>
            <Icon name="refresh" />
            تحديث
          </button>
          <a className="btn btn--primary" href="/api/stats/events.csv" download>
            <Icon name="download" />
            تصدير CSV
          </a>
        </div>
      </div>

      <BranchPicker branches={branches} value={branchId} onChange={setBranchId} all />

      {error && !stats && <p role="alert" className="stats__note">تعذّر الاتصال بالخادم. تأكد أنه شغّال وحدّث الصفحة.</p>}
      {!stats && !error && <Loader />}

      {stats && f && (
        <>
          {empty && (
            <p className="stats__note">
              لسه ما في طلبات. جرّب بنفسك: سوّي طلب من <a href="/staff">شاشة الموظف</a> وامسح الرمز من هاتفك.
            </p>
          )}

          <section className="hero card" aria-label="وصول التنبيه">
            <div
              className="ring"
              style={{ ['--p' as string]: Math.round((stats.rates.reach ?? 0) * 100) }}
              role="img"
              aria-label={`وصول التنبيه ${pct(stats.rates.reach)}`}
            >
              <span className="ring__value">{pct(stats.rates.reach)}</span>
            </div>
            <div className="hero__text">
              <h2>هل يرنّ الهاتف؟</h2>
              <p className="muted">
                من الزبائن اللي فعّلوا التنبيه ({f.readyEnabled} طلب جاهز)، وصل التنبيه لـ {f.delivered}.
              </p>
              <p>
                <Chip verdict={REACH_VERDICT(stats.rates.reach)} /> <span className="muted">الهدف 95% فأكثر</span>
              </p>
            </div>
          </section>

          <section className="kpis" aria-label="أرقام رئيسية">
            <div className="card kpi">
              <span className="muted">الطلبات</span>
              <strong>{f.orders}</strong>
            </div>
            <div className="card kpi">
              <span className="muted">نسبة المسح</span>
              <strong>{pct(stats.rates.scan)}</strong>
              <Chip verdict={SCAN_VERDICT(stats.rates.scan)} />
              <small className="muted">الهدف 60%</small>
            </div>
            <div className="card kpi">
              <span className="muted">نسبة التفعيل</span>
              <strong>{pct(stats.rates.enable)}</strong>
              <small className="muted">ممن مسحوا الرمز</small>
            </div>
            <div className="card kpi">
              <span className="muted">سمعوا الرنين</span>
              <strong>
                {stats.heard.yes}
                <span className="kpi__sub"> / {stats.heard.yes + stats.heard.no}</span>
              </strong>
              <small className="muted">من أجابوا على السؤال</small>
            </div>
          </section>

          <section className="card" aria-label="رحلة الطلب">
            <h2>رحلة الطلب</h2>
            <ol className="funnel">
              {steps.map((s) => (
                <li key={s.label}>
                  <span>{s.label}</span>
                  <Bar value={s.value / top} />
                  <strong>{s.value}</strong>
                </li>
              ))}
            </ol>
          </section>

          <section aria-label="حسب الجهاز">
            <h2>حسب نوع الجهاز</h2>
            <div className="devices">
              {DEVICES.filter((d) => d !== 'other' || stats.byDevice.other.orders > 0).map((d) => {
                const dev = stats.byDevice[d];
                return (
                  <article key={d} className="card device">
                    <header>
                      <h3>{DEVICE_LABEL[d]}</h3>
                      <span className="muted">{dev.orders} طلب</span>
                    </header>
                    <Channel title="إشعار المتصفح" stat={dev.push} />
                    <Channel title="رنين الصفحة" stat={dev.page} />
                  </article>
                );
              })}
            </div>
          </section>

          <p className="muted stats__foot">
            تتحدّث الأرقام كل 10 ثوانٍ · آخر تحديث {new Date(stats.generatedAt).toLocaleTimeString('ar-IQ')}
          </p>
        </>
      )}
    </main>
  );
}
