import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type BranchSubscription, type Cashier, type Prices } from '../api';
import '../styles/cards.css';
import '../styles/forms.css';
import '../styles/staff.css';
import '../styles/billing.css';
import '../styles/team.css';
import { VenueNav } from './auth';
import { day, money, STATUS_LABEL } from './billingFormat';
import { Icon } from './Icon';
import { Loader } from './Loader';

const EMPTY = { name: '', username: '', pin: '', branchId: '' };
const PIN_PROPS = {
  required: true,
  dir: 'ltr',
  inputMode: 'numeric',
  autoComplete: 'off',
  pattern: '\\d{6,8}',
  title: 'من 6 إلى 8 أرقام',
  maxLength: 8,
} as const;

type Run = (action: () => Promise<unknown>, done: string) => Promise<boolean>;

function CashierCard({ cashier, branches, run }: { cashier: Cashier; branches: BranchSubscription[]; run: Run }) {
  /** null = the new-PIN form is closed */
  const [pin, setPin] = useState<string | null>(null);

  async function savePin(e: FormEvent) {
    e.preventDefault();
    if (await run(() => api.updateCashier(cashier.id, { pin: pin! }), 'تم تغيير الرمز')) setPin(null);
  }

  return (
    <li className={`card member${cashier.active ? '' : ' member--off'}`}>
      <header className="member__top">
        <span className="avatar" aria-hidden="true">
          {cashier.name.trim().charAt(0)}
        </span>
        <div className="member__id">
          <strong>{cashier.name}</strong>
          <bdi dir="ltr">{cashier.username}</bdi>
        </div>
        <span className={`pill${cashier.active ? '' : ' pill--off'}`}>{cashier.active ? 'فعّال' : 'موقوف'}</span>
      </header>

      <dl className="facts" aria-label="آخر 24 ساعة">
        <div>
          <dt>أنشأ (24 ساعة)</dt>
          <dd>{cashier.created}</dd>
        </div>
        <div>
          <dt>سلّم (24 ساعة)</dt>
          <dd>{cashier.collected}</dd>
        </div>
      </dl>

      {branches.length > 1 && (
        <label className="branch-picker">
          الفرع
          <select value={cashier.branchId} onChange={(e) => void run(() => api.updateCashier(cashier.id, { branchId: e.target.value }), 'تم نقل الكاشير')}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {pin === null ? (
        <div className="member__actions">
          <button type="button" className="btn" onClick={() => setPin('')}>
            <Icon name="key" />
            رمز جديد
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void run(() => api.updateCashier(cashier.id, { active: !cashier.active }), cashier.active ? 'تم الإيقاف' : 'تم التفعيل')}
          >
            <Icon name="power" />
            {cashier.active ? 'أوقف' : 'فعّل'}
          </button>
        </div>
      ) : (
        <form className="form" onSubmit={savePin}>
          <label>
            الرمز الجديد (6 إلى 8 أرقام)
            <input {...PIN_PROPS} autoFocus value={pin} onChange={(e) => setPin(e.target.value)} />
          </label>
          <div className="member__actions">
            <button type="submit" className="btn btn--primary">
              <Icon name="check" />
              احفظ الرمز
            </button>
            <button type="button" className="btn" onClick={() => setPin(null)}>
              إلغاء
            </button>
          </div>
        </form>
      )}
    </li>
  );
}

function BranchCard({ branch, run }: { branch: BranchSubscription; run: Run }) {
  /** null = not renaming */
  const [name, setName] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (name === branch.name || (await run(() => api.renameBranch(branch.id, name!), 'تم تغيير اسم الفرع'))) setName(null);
  }

  return (
    <li className="card member">
      {name === null ? (
        <header className="member__top">
          <div className="member__id">
            <strong>{branch.name}</strong>
            <span className={`state state--${branch.status}`}>{STATUS_LABEL[branch.status]}</span>
          </div>
          <button type="button" className="iconbtn" aria-label={`غيّر اسم ${branch.name}`} title="غيّر الاسم" onClick={() => setName(branch.name)}>
            <Icon name="edit" />
          </button>
        </header>
      ) : (
        <form className="form" onSubmit={save}>
          <label>
            اسم الفرع
            <input required autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="member__actions">
            <button type="submit" className="btn btn--primary">
              <Icon name="check" />
              احفظ
            </button>
            <button type="button" className="btn" onClick={() => setName(null)}>
              إلغاء
            </button>
          </div>
        </form>
      )}
      <dl className="facts">
        <div>
          <dt>بالشهر</dt>
          <dd>{money(branch.monthly)}</dd>
        </div>
        <div>
          <dt>لغاية</dt>
          <dd>{day(branch.paidUntil)}</dd>
        </div>
      </dl>
    </li>
  );
}

/** Manager: cashier accounts, branch names, and what each branch's subscription is. */
export default function TeamPage() {
  const [cashiers, setCashiers] = useState<Cashier[] | null>(null);
  const [subscription, setSubscription] = useState<{ prices: Prices; branches: BranchSubscription[] } | null>(null);
  /** null = the add form is closed */
  const [form, setForm] = useState<typeof EMPTY | null>(null);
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

  const run: Run = async (action, done) => {
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 409
          ? 'الاسم مستخدم، اختار غيره'
          : 'تأكد من البيانات: اسم المستخدم 3 أحرف إنكليزية أو أكثر، والرمز من 6 إلى 8 أرقام',
      );
      return false;
    }
    setNotice(done);
    load();
    return true;
  };

  async function add(e: FormEvent) {
    e.preventDefault();
    const data = form!;
    if (await run(() => api.addCashier({ ...data, branchId: data.branchId || undefined }), 'تم إنشاء الكاشير. أعطه اسم المستخدم والرمز.')) {
      setForm(null);
    }
  }

  return (
    <main className="staff team" dir="rtl" lang="ar">
      <VenueNav current="team" />
      <div className="page-title">
        <h1>الفريق والفروع</h1>
        <p className="muted">الكاشير ينشئ الطلبات ويسلمها بس.</p>
      </div>

      {/* Fixed at the bottom so it is seen wherever the page is scrolled to. */}
      {(error || notice) && (
        <p role={error ? 'alert' : 'status'} className={`toast${error ? ' toast--error' : ''}`}>
          <span>{error ?? notice}</span>
          <button
            type="button"
            aria-label="إغلاق"
            onClick={() => {
              setError(null);
              setNotice(null);
            }}
          >
            ×
          </button>
        </p>
      )}

      {!cashiers || !subscription ? (
        !error && <Loader />
      ) : (
        <>
          <section aria-label="الكاشير">
            <div className="section-head">
              <h2>الكاشير ({cashiers.length})</h2>
              {!form && (
                <button type="button" className="btn btn--primary" onClick={() => setForm(EMPTY)}>
                  <Icon name="plus" />
                  كاشير جديد
                </button>
              )}
            </div>

            {form && (
              <form className="card form team__add" onSubmit={add} aria-label="إضافة كاشير">
                <label>
                  اسم الموظف
                  <input required autoFocus maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </label>
                <label>
                  اسم المستخدم (إنكليزي)
                  <input
                    required
                    dir="ltr"
                    autoCapitalize="none"
                    autoComplete="off"
                    minLength={3}
                    maxLength={32}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                  />
                </label>
                <label>
                  الرمز (PIN)
                  <input {...PIN_PROPS} value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} />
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
                <div className="member__actions">
                  <button type="submit" className="btn btn--primary">
                    <Icon name="plus" />
                    أضف الكاشير
                  </button>
                  <button type="button" className="btn" onClick={() => setForm(null)}>
                    إلغاء
                  </button>
                </div>
              </form>
            )}

            {cashiers.length === 0 ? (
              !form && (
                <div className="card team__empty">
                  <p className="muted">ما في كاشير بعد.</p>
                </div>
              )
            ) : (
              <ul className="rows">
                {cashiers.map((c) => (
                  <CashierCard key={c.id} cashier={c} branches={branches} run={run} />
                ))}
              </ul>
            )}
          </section>

          <section aria-label="الفروع والاشتراك">
            <div className="section-head">
              <h2>الفروع والاشتراك</h2>
            </div>
            <ul className="rows">
              {branches.map((b) => (
                <BranchCard key={b.id} branch={b} run={run} />
              ))}
            </ul>
            <p className="muted team__note">السنوي بسعر {subscription.prices.yearlyMonths} أشهر. للدفع أو إضافة فرع تواصل مع إدارة دوري.</p>
          </section>
        </>
      )}
    </main>
  );
}
