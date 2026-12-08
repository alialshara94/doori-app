import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type Prices, type SubscriptionOverview } from '../api';
import { navigate } from '../nav';
import '../styles/cards.css';
import '../styles/forms.css';
import '../styles/billing.css';
import { AdminNav } from './AdminNav';
import { useMe } from './auth';
import { day, money, priceFor, STATUS_LABEL } from './billingFormat';
import { CupIcon } from './CupIcon';
import { Icon } from './Icon';
import { Loader } from './Loader';

type Branch = SubscriptionOverview['branches'][number];

const PERIODS = [
  { months: 1, label: 'شهر' },
  { months: 3, label: '3 أشهر' },
  { months: 6, label: '6 أشهر' },
  { months: 12, label: 'سنة' },
];

function PricingForm({ prices, onSave }: { prices: Prices; onSave: (p: Prices) => void }) {
  const [draft, setDraft] = useState(prices);
  const field = (key: keyof Prices, label: string, max: number) => (
    <label>
      {label}
      <input type="number" required dir="ltr" min={key === 'yearlyMonths' ? 1 : 0} max={max} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) })} />
    </label>
  );
  return (
    <form
      className="card form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft);
      }}
    >
      {field('baseMonthly', 'اشتراك المحل بالشهر (يشمل الفرع الأول)', 10_000_000)}
      {field('extraBranchMonthly', 'كل فرع إضافي بالشهر', 10_000_000)}
      {field('yearlyMonths', 'السنة تنحسب كم شهر', 12)}
      <button type="submit" className="btn btn--primary">
        <Icon name="check" />
        احفظ الأسعار
      </button>
    </form>
  );
}

function BranchRow({ branch, prices, onPay }: { branch: Branch; prices: Prices; onPay: (months: number, amount: number, note: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [months, setMonths] = useState(1);
  /** null = follow the list price */
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const total = amount ?? priceFor(branch.isMain, months, prices);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await onPay(months, total, note);
    setBusy(false);
    setOpen(false);
    setAmount(null);
    setNote('');
  }

  return (
    <li className="card row">
      <header>
        <strong>{branch.name}</strong>
        <span className={`state state--${branch.status}`}>{STATUS_LABEL[branch.status]}</span>
      </header>
      <p className="muted">
        {money(branch.monthly)} بالشهر · لغاية {day(branch.paidUntil)}
      </p>
      {open ? (
        <form className="form" onSubmit={submit}>
          <label>
            المدة
            <select
              value={months}
              onChange={(e) => {
                setMonths(Number(e.target.value));
                setAmount(null);
              }}
            >
              {PERIODS.map((p) => (
                <option key={p.months} value={p.months}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            المبلغ المستلم (د.ع)
            <input type="number" required min={0} dir="ltr" value={total} onChange={(e) => setAmount(Number(e.target.value))} />
          </label>
          <label>
            ملاحظة (اختياري)
            <input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="row__actions">
            <button type="submit" className="btn btn--primary" disabled={busy}>
              <Icon name="check" />
              أكد الدفعة
            </button>
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              إلغاء
            </button>
          </div>
        </form>
      ) : (
        <div className="row__actions">
          <button type="button" className="btn" onClick={() => setOpen(true)}>
            <Icon name="wallet" />
            سجّل دفعة
          </button>
        </div>
      )}
    </li>
  );
}

/** System admin: prices, who is paid up, and the money received. */
export default function SubscriptionsPage() {
  const me = useMe();
  const [data, setData] = useState<SubscriptionOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api.admin
        .subscriptions()
        .then(setData)
        .catch(() => setError('تعذّر الاتصال بالخادم')),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, done: string) {
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(done);
    } catch {
      setError('تعذّر تنفيذ العملية (قد يكون الاسم مستخدماً). حدّث الصفحة وحاول.');
    }
    await load();
  }

  async function logout() {
    await api.logout().catch(() => undefined);
    navigate('/login', { replace: true });
  }

  const addBranch = (venueId: string, venueName: string) => {
    const name = window.prompt(`اسم الفرع الجديد لـ ${venueName}:`);
    if (name) void run(() => api.admin.addBranch(venueId, name), 'تمت إضافة الفرع (14 يوم تجربة)');
  };

  const venues = [...new Map((data?.branches ?? []).map((b) => [b.venueId, b.venueName]))];
  const count = (...states: Branch['status'][]) => data?.branches.filter((b) => states.includes(b.status)).length ?? 0;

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
      <AdminNav current="subscriptions" />
      <div className="page-title">
        <h1>الاشتراكات</h1>
        <p className="muted">الأسعار، حالة كل فرع، والدفعات المستلمة.</p>
      </div>

      {error && (
        <p role="alert" className="form__error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="note">
          {notice}
        </p>
      )}
      {!data && !error && <Loader />}

      {data && (
        <>
          <div className="tiles" aria-label="ملخص">
            <div className="card tile">
              <b>{money(data.receivedThisMonth)}</b>
              <span>المستلم هذا الشهر</span>
            </div>
            <div className="card tile">
              <b>{money(data.monthlyRecurring)}</b>
              <span>الدخل الشهري المتوقع</span>
            </div>
            <div className="card tile">
              <b>{count('grace', 'expired')}</b>
              <span>فروع متأخرة أو منتهية</span>
            </div>
          </div>

          <section aria-label="الأسعار">
            <h2>الأسعار</h2>
            <PricingForm prices={data.prices} onSave={(p) => void run(() => api.admin.setPrices(p), 'تم حفظ الأسعار')} />
          </section>

          {venues.map(([venueId, venueName]) => (
            <section key={venueId} aria-label={venueName}>
              <div className="section-head">
                <h2>{venueName}</h2>
                <button type="button" className="btn" onClick={() => addBranch(venueId, venueName)}>
                  <Icon name="plus" />
                  أضف فرع
                </button>
              </div>
              <ul className="rows">
                {data.branches
                  .filter((b) => b.venueId === venueId)
                  .map((b) => (
                    <BranchRow
                      key={b.id}
                      branch={b}
                      prices={data.prices}
                      onPay={(months, amount, note) => run(() => api.admin.recordPayment(b.id, { months, amount, note }), `تم تسجيل ${money(amount)}`)}
                    />
                  ))}
              </ul>
            </section>
          ))}

          <section aria-label="سجل الدفعات">
            <h2>سجل الدفعات</h2>
            {data.payments.length === 0 ? (
              <div className="card">
                <p className="muted">ما في دفعات بعد.</p>
              </div>
            ) : (
              <ul className="rows">
                {data.payments.map((p) => (
                  <li key={p.id} className="card row">
                    <header>
                      <strong>
                        {p.venueName} · {p.branchName}
                      </strong>
                      <b>{money(p.amount)}</b>
                    </header>
                    <p className="muted">
                      {day(p.createdAt)} · {p.months} شهر · لغاية {day(p.periodEnd)}
                      {p.note ? ` · ${p.note}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
