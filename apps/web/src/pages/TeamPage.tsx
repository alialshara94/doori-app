import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type BranchSubscription, type Cashier, type Prices } from '../api';
import '../styles/cards.css';
import '../styles/forms.css';
import '../styles/staff.css';
import '../styles/billing.css';
import { VenueNav } from './auth';
import { day, money, STATUS_LABEL } from './billingFormat';
import { Loader } from './Loader';

const EMPTY = { name: '', username: '', pin: '', branchId: '' };

/** Manager: cashier accounts, branch names, and what each branch's subscription is. */
export default function TeamPage() {
  const [cashiers, setCashiers] = useState<Cashier[] | null>(null);
  const [subscription, setSubscription] = useState<{ prices: Prices; branches: BranchSubscription[] } | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([api.cashiers(), api.subscription()])
      .then(([c, s]) => {
        setCashiers(c);
        setSubscription(s);
      })
      .catch(() => setError('تعذّر الاتصال بالخادم'));
  }, []);
  useEffect(load, [load]);

  const branches = subscription?.branches ?? [];

  async function run(action: () => Promise<unknown>, done: string) {
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(done);
      load();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 409
          ? 'الاسم مستخدم، اختار غيره'
          : 'تأكد من البيانات: اسم المستخدم 3 أحرف إنكليزية أو أكثر، والرمز من 6 إلى 8 أرقام',
      );
    }
  }

  const add = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api.addCashier({ ...form, branchId: form.branchId || undefined });
      setForm(EMPTY);
    }, 'تم إنشاء الكاشير. أعطه اسم المستخدم والرمز.');
  };

  const newPin = (c: Cashier) => {
    const pin = window.prompt(`رمز جديد لـ ${c.name} (6 إلى 8 أرقام):`);
    if (pin) void run(() => api.updateCashier(c.id, { pin }), 'تم تغيير الرمز');
  };

  const rename = (b: BranchSubscription) => {
    const name = window.prompt('اسم الفرع:', b.name);
    if (name && name !== b.name) void run(() => api.renameBranch(b.id, name), 'تم تغيير اسم الفرع');
  };

  return (
    <main className="staff" dir="rtl" lang="ar">
      <VenueNav current="team" />
      <div className="page-title">
        <h1>الفريق والفروع</h1>
        <p className="muted">الكاشير ينشئ الطلبات ويسلمها بس، بدون إحصاءات أو إعدادات.</p>
      </div>

      {error && (
        <p role="alert" className="staff__error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="note">
          {notice}
        </p>
      )}

      <section aria-label="الكاشير">
        <h2>الكاشير</h2>
        {!cashiers ? (
          !error && <Loader />
        ) : cashiers.length === 0 ? (
          <div className="card">
            <p className="muted">ما في كاشير بعد. أضف أول واحد من الأسفل.</p>
          </div>
        ) : (
          <ul className="rows">
            {cashiers.map((c) => (
              <li key={c.id} className={`card row${c.active ? '' : ' row--off'}`}>
                <header>
                  <strong>{c.name}</strong>
                  <span className={`pill${c.active ? '' : ' pill--off'}`}>{c.active ? 'فعّال' : 'موقوف'}</span>
                </header>
                <p className="muted">
                  <bdi dir="ltr">{c.username}</bdi> · آخر 24 ساعة: أنشأ {c.created}، سلّم {c.collected}
                </p>
                {branches.length > 1 && (
                  <label className="branch-picker">
                    الفرع
                    <select value={c.branchId} onChange={(e) => void run(() => api.updateCashier(c.id, { branchId: e.target.value }), 'تم نقل الكاشير')}>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="row__actions">
                  <button type="button" className="btn" onClick={() => newPin(c)}>
                    رمز جديد
                  </button>
                  <button type="button" className="btn" onClick={() => void run(() => api.updateCashier(c.id, { active: !c.active }), c.active ? 'تم الإيقاف' : 'تم التفعيل')}>
                    {c.active ? 'أوقف' : 'فعّل'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form className="card form" onSubmit={add} aria-label="إضافة كاشير">
        <strong>إضافة كاشير</strong>
        <label>
          اسم الموظف
          <input required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label>
          اسم المستخدم (إنكليزي)
          <input required dir="ltr" autoCapitalize="none" autoComplete="off" minLength={3} maxLength={32} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        </label>
        <label>
          الرمز (PIN)
          <input required dir="ltr" inputMode="numeric" autoComplete="off" pattern="\d{6,8}" title="من 6 إلى 8 أرقام" maxLength={8} value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} />
        </label>
        {branches.length > 1 && (
          <label>
            الفرع
            <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
              {branches.map((b) => (
                <option key={b.id} value={b.isMain ? '' : b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="submit" className="btn btn--primary btn--big">
          أضف الكاشير
        </button>
      </form>

      {subscription && (
        <section aria-label="الفروع والاشتراك">
          <h2>الفروع والاشتراك</h2>
          <ul className="rows">
            {branches.map((b) => (
              <li key={b.id} className="card row">
                <header>
                  <strong>{b.name}</strong>
                  <span className={`state state--${b.status}`}>{STATUS_LABEL[b.status]}</span>
                </header>
                <p className="muted">
                  {money(b.monthly)} بالشهر · لغاية {day(b.paidUntil)}
                </p>
                <div className="row__actions">
                  <button type="button" className="btn" onClick={() => rename(b)}>
                    غيّر الاسم
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p className="muted">
            السنوي بسعر {subscription.prices.yearlyMonths} أشهر. للدفع أو إضافة فرع تواصل مع إدارة دوري.
          </p>
        </section>
      )}
    </main>
  );
}
