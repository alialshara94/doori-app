import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type AccessRequest, type AdminVenue } from '../api';
import '../styles/cards.css';
import '../styles/forms.css';
import { navigate } from '../nav';
import { AdminNav } from './AdminNav';
import { useMe } from './auth';
import { CupIcon } from './CupIcon';
import { Icon } from './Icon';
import { Loader } from './Loader';

type Secret = { title: string; email: string; password: string; emailed?: boolean };

const dateText = (iso: string): string => new Date(iso).toLocaleDateString('ar-IQ-u-nu-latn');

/** System admin: approve join requests, create venues and their logins. */
export default function AdminPage() {
  const me = useMe();
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [venues, setVenues] = useState<AdminVenue[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [secret, setSecret] = useState<Secret | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', email: '', slug: '' });

  const load = useCallback(() => {
    Promise.all([api.admin.requests(), api.admin.venues()])
      .then(([r, v]) => {
        setRequests(r);
        setVenues(v);
        setLoaded(true);
      })
      .catch(() => setError('تعذّر الاتصال بالخادم'));
  }, []);
  useEffect(load, [load]);

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
      load();
    } catch {
      setError('تعذّر تنفيذ العملية (قد يكون الإيميل أو الرابط مستخدماً)');
    }
  }

  const approve = (r: AccessRequest) =>
    run(async () => {
      const c = await api.admin.approve(r.id);
      setSecret({ title: `تمت الموافقة على ${c.venue.name} (/v/${c.venue.slug})`, email: c.email, password: c.tempPassword, emailed: c.emailed });
    });

  const create = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const c = await api.admin.createVenue({ name: form.name, email: form.email, ...(form.slug ? { slug: form.slug } : {}) });
      setSecret({ title: `تم إنشاء ${c.venue.name} (/v/${c.venue.slug})`, email: c.email, password: c.tempPassword, emailed: c.emailed });
      setForm({ name: '', email: '', slug: '' });
    });
  };

  const resetPassword = (v: AdminVenue) =>
    run(async () => {
      const r = await api.admin.resetPassword(v.id);
      setSecret({ title: `كلمة سر جديدة لـ ${v.name}`, email: r.email, password: r.tempPassword });
    });

  const addOwner = (v: AdminVenue) => {
    const email = window.prompt(`إيميل مالك ${v.name}:`);
    if (!email) return;
    void run(async () => {
      const r = await api.admin.createOwner(v.id, email);
      setSecret({ title: `تم إنشاء مستخدم لـ ${v.name}`, email: r.email, password: r.tempPassword });
    });
  };

  async function logout() {
    await api.logout().catch(() => undefined);
    navigate('/login', { replace: true });
  }

  const pending = requests.filter((r) => r.status === 'pending');

  return (
    <main className="admin" dir="rtl" lang="ar">
      <header className="appbar">
        <span className="appbar__avatar">
          <CupIcon size="1.5rem" />
        </span>
        <div className="appbar__title">
          <img src="/doori-horizontal-color.svg" alt="دوري" height={20} />
          <small dir="ltr">{me.email}</small>
        </div>
        <button type="button" className="iconbtn" onClick={() => void logout()} aria-label="خروج" title="خروج">
          <Icon name="logout" />
        </button>
      </header>
      <AdminNav current="venues" />
      <div className="page-title">
        <h1>إدارة دوري</h1>
        <p className="muted">وافق على الطلبات وأدِر الجهات.</p>
      </div>
      <div className="tiles" aria-label="ملخص">
        <div className="card tile">
          <b>{pending.length}</b>
          <span>بانتظار القرار</span>
        </div>
        <div className="card tile">
          <b>{venues.length}</b>
          <span>الجهات</span>
        </div>
        <div className="card tile">
          <b>{venues.reduce((sum, v) => sum + v.orders, 0)}</b>
          <span>كل الطلبات</span>
        </div>
      </div>

      {error && (
        <p role="alert" className="form__error">
          {error}
        </p>
      )}

      {secret && (
        <section className="admin__secret" role="status" aria-label="بيانات الدخول">
          <p>
            <strong>{secret.title}</strong>
          </p>
          <p>
            الإيميل: <code>{secret.email}</code>
          </p>
          <p>
            كلمة السر المؤقتة: <code>{secret.password}</code>
          </p>
          <p className="muted">
            {secret.emailed
              ? 'أُرسلت بيانات الدخول إلى إيميل الجهة. تظهر هنا مرة وحدة فقط.'
              : 'تظهر هنا مرة وحدة فقط. أعطِها للجهة (الإيميل غير مفعّل أو لم يُرسل).'}
          </p>
          <div className="admin__actions">
            <button type="button" className="btn btn--primary" onClick={() => void navigator.clipboard?.writeText(secret.password)}>
              <Icon name="copy" />
              انسخ كلمة السر
            </button>
            <button type="button" className="btn" onClick={() => setSecret(null)}>
              إخفاء
            </button>
          </div>
        </section>
      )}

      <section aria-label="طلبات الانضمام">
        <h2>طلبات الانضمام ({pending.length})</h2>
        {!loaded && !error ? (
          <Loader />
        ) : requests.length === 0 ? (
          <div className="card">
            <p className="muted">ما في طلبات بعد.</p>
          </div>
        ) : (
          <ul className="admin__list">
            {requests.map((r) => (
              <li key={r.id} className={`card admin__row admin__row--${r.status}`}>
                <header>
                  <span className="avatar" aria-hidden="true">{r.venueName.slice(0, 1)}</span>
                  <strong>{r.venueName}</strong>
                  <span className={`pill${r.status === 'pending' ? '' : ' pill--off'}`}>
                    {r.status === 'pending' ? 'بانتظار القرار' : r.status === 'approved' ? 'موافَق عليه' : 'مرفوض'}
                  </span>
                </header>
                <ul className="meta">
                  <li>
                    <Icon name="mail" />
                    <bdi>{r.email}</bdi>
                  </li>
                  {r.phone && (
                    <li>
                      <Icon name="phone" />
                      <bdi dir="ltr">{r.phone}</bdi>
                    </li>
                  )}
                  <li>
                    <Icon name="clock" />
                    {dateText(r.createdAt)}
                  </li>
                </ul>
                {r.note && <p className="note">{r.note}</p>}
                {r.status === 'pending' && (
                  <div className="admin__actions">
                    <button type="button" className="btn btn--primary" onClick={() => void approve(r)}>
                      <Icon name="check" />
                      وافق وأنشئ الحساب
                    </button>
                    <button type="button" className="btn" onClick={() => void run(() => api.admin.reject(r.id))}>
                      <Icon name="close" />
                      ارفض
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="الجهات">
        <h2>الجهات ({venues.length})</h2>
        <ul className="admin__list">
          {venues.map((v) => (
            <li key={v.id} className="card admin__row">
              <header>
                <span className="avatar" aria-hidden="true">{v.name.slice(0, 1)}</span>
                <strong>{v.name}</strong>
                <span className={`pill${v.active ? '' : ' pill--off'}`}>{v.active ? 'فعّال' : 'موقوف'}</span>
              </header>
              <ul className="meta">
                <li>
                  <Icon name="link" />
                  <bdi dir="ltr">/v/{v.slug}</bdi>
                </li>
                <li>
                  <Icon name="mail" />
                  <bdi>{v.ownerEmail ?? 'بدون مالك'}</bdi>
                </li>
                <li>
                  <Icon name="counter" />
                  {v.orders} طلب
                </li>
              </ul>
              <div className="admin__actions">
                {v.ownerEmail ? (
                  <button type="button" className="btn" onClick={() => void resetPassword(v)}>
                    <Icon name="key" />
                    كلمة سر جديدة
                  </button>
                ) : (
                  <button type="button" className="btn btn--primary" onClick={() => addOwner(v)}>
                    <Icon name="plus" />
                    أضف مستخدم
                  </button>
                )}
                <button type="button" className="btn" onClick={() => void run(() => api.admin.setActive(v.id, !v.active))}>
                  <Icon name="power" />
                  {v.active ? 'أوقف' : 'فعّل'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="إنشاء جهة">
        <h2>إنشاء جهة ومستخدم</h2>
        <form className="card form" onSubmit={create}>
          <label>
            اسم المحل
            <input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label>
            إيميل المالك
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} dir="ltr" />
          </label>
          <label>
            الرابط (اختياري، حروف لاتينية)
            <input value={form.slug} placeholder="cafe-noor" onChange={(e) => setForm({ ...form, slug: e.target.value })} dir="ltr" />
          </label>
          <button type="submit" className="btn btn--primary btn--big">
            <Icon name="plus" />
            أنشئ
          </button>
        </form>
      </section>
    </main>
  );
}
