import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { io } from 'socket.io-client';
import { api, ApiError, customerUrl, refreshSession, type Order } from '../api';
import '../styles/cards.css';
import '../styles/staff.css';
import '../styles/billing.css';
import '../styles/forms.css';
import { useMe, VenueNav } from './auth';
import { BranchPicker, useBranches } from './branches';
import { CupIcon } from './CupIcon';
import { Loader } from './Loader';
import { OrderCard } from './OrderCard';
import { applyOrderUpdate } from './staffOrders';
import { Icon } from './Icon';

/** Staff screen: create an order (shows a big QR), then mark ready / collected. */
export default function StaffPage() {
  const me = useMe();
  const { branches, branch, pick } = useBranches(me);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [baseUrl, setBaseUrl] = useState(window.location.origin);
  const [number, setNumber] = useState('');
  const [latest, setLatest] = useState<Order | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Keep "قبل 3 د" fresh without refetching.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const load = useCallback(() => {
    api
      .listOpen()
      .then((list) => {
        setOrders(list);
        setLoaded(true);
      })
      .catch(() => setError('تعذّر الاتصال بالخادم'));
  }, []);

  useEffect(() => {
    load();
    // Fetched now, so a deployment during the shift cannot take the QR code away.
    void import('qrcode').catch(() => undefined);
    api
      .config()
      .then((c) => setBaseUrl(c.publicWebUrl))
      .catch(() => undefined);

    // Live updates: other staff devices, and our own button presses.
    const socket = io({ transports: ['websocket', 'polling'] });
    let retried = false;
    socket.on('connect', () => {
      setLive(true);
      // The room is chosen from the access cookie, which may have just expired.
      socket.emit('staff:join', (reply?: { ok: boolean }) => {
        if (reply?.ok || retried) return;
        retried = true;
        void refreshSession().then((ok) => ok && socket.disconnect().connect()).catch(() => undefined);
      });
      load(); // catch up on anything missed while disconnected
    });
    socket.on('disconnect', () => setLive(false));
    socket.on('order:status', (updated: Order) => setOrders((list) => applyOrderUpdate(list, updated)));
    return () => {
      socket.disconnect();
    };
  }, [load]);

  // Render the QR for the latest order. The QR library is loaded on demand.
  useEffect(() => {
    if (!latest) {
      setQr(null);
      return;
    }
    let cancelled = false;
    void import('qrcode').then(({ default: QRCode }) =>
      QRCode.toDataURL(customerUrl(baseUrl, latest.token), {
        width: 640,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#102A43', light: '#FFFFFF' },
      }).then((url) => {
        if (!cancelled) setQr(url);
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [latest, baseUrl]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const value = number.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    try {
      const order = await api.createOrder(value, branch?.id);
      setLatest(order);
      setOrders((list) => applyOrderUpdate(list, order));
      setNumber('');
    } catch (err) {
      setError(err instanceof ApiError && err.status === 402 ? 'انتهى اشتراك هذا الفرع' : 'رقم الطلب غير صالح (حروف أو أرقام فقط، حتى 16)');
    } finally {
      setBusy(false);
    }
  }

  async function act(order: Order, action: 'ready' | 'collected') {
    setError(null);
    try {
      const updated = await (action === 'ready' ? api.markReady(order.id) : api.markCollected(order.id));
      setOrders((list) => applyOrderUpdate(list, updated));
      if (action === 'collected' && latest?.id === order.id) setLatest(null);
    } catch {
      setError('تعذّر تحديث الطلب، حدّث الصفحة وحاول مرة ثانية');
      load();
    }
  }

  // A manager hears every branch; show the chosen one.
  const open = branch ? orders.filter((o) => !o.branchId || o.branchId === branch.id) : orders;
  const preparing = open.filter((o) => o.status === 'created');
  const ready = open.filter((o) => o.status === 'ready');

  return (
    <main className="staff" dir="rtl" lang="ar">
      <VenueNav current="staff">
        <span className={`live${live ? ' live--on' : ''}`}>
          <span className="live__dot" aria-hidden="true" />
          {live ? 'متصل' : 'غير متصل'}
        </span>
      </VenueNav>

      <div className="page-title">
        <h1>الكاونتر</h1>
        <p className="muted">أنشئ الطلب، واضغط "جاهز" لما يخلص.</p>
      </div>

      <BranchPicker branches={branches} value={branch?.id} onChange={pick} />

      {branch?.blocked && (
        <p role="alert" className="staff__error">
          انتهى اشتراك هذا الفرع. الطلبات المفتوحة تكمل، بس ما تكدر تنشئ طلب جديد.
        </p>
      )}

      <form className="card create" onSubmit={onCreate}>
        <label htmlFor="order-number">رقم الطلب</label>
        <div className="create__row">
          <input
            id="order-number"
            placeholder="مثال: 47"
            inputMode="numeric"
            autoComplete="off"
            maxLength={16}
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
          <button type="submit" className="btn btn--primary btn--big" disabled={busy || !number.trim() || branch?.blocked}>
            <Icon name="plus" />
            أنشئ
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="staff__error">
          {error}
        </p>
      )}

      {latest && (
        <div className="modal" onClick={() => setLatest(null)}>
          <section
            className="card qr"
            role="dialog"
            aria-modal="true"
            aria-label="رمز الطلب"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="qr__tag">طلب {latest.displayNumber}</p>
            <div className="qr__number">{latest.displayNumber}</div>
            <div className="qr__code">
              {qr ? <img src={qr} alt={`رمز QR للطلب ${latest.displayNumber}`} width={320} height={320} /> : <p>…</p>}
            </div>
            <p className="muted qr__hint">اطلب من الزبون مسح الرمز بكاميرا هاتفه</p>
            <button type="button" className="btn btn--primary" onClick={() => setLatest(null)} autoFocus>
              تمام، إغلاق
            </button>
          </section>
        </div>
      )}

      <section aria-label="الطلبات المفتوحة">
        <div className="orders__head">
          <h2>الطلبات المفتوحة ({open.length})</h2>
        </div>

        {!loaded && open.length === 0 ? (
          !error && <Loader />
        ) : open.length === 0 ? (
          <div className="card empty">
            <span className="empty__icon">
              <CupIcon size="2.6rem" />
            </span>
            <p>
              <strong>ما في طلبات مفتوحة</strong>
            </p>
            <p className="muted">أنشئ طلباً جديداً من الأعلى.</p>
          </div>
        ) : (
          <>
            <div className="summary" aria-label="ملخص">
              <span className="chip">قيد التحضير <b>{preparing.length}</b></span>
              <span className="chip chip--ready">جاهز للاستلام <b>{ready.length}</b></span>
            </div>
            {[
              { title: 'قيد التحضير', list: preparing },
              { title: 'جاهزة للاستلام', list: ready },
            ]
              .filter((g) => g.list.length > 0)
              .map(({ title, list }) => (
                <div key={title} className="group">
                  <h3>{title}</h3>
                  <ul className="orders">
                    {list.map((o) => (
                      <OrderCard key={o.id} order={o} now={now} onAct={(action) => void act(o, action)} onShowQr={() => setLatest(o)} />
                    ))}
                  </ul>
                </div>
              ))}
          </>
        )}
      </section>
    </main>
  );
}
