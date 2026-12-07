import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { io } from 'socket.io-client';
import { api, customerUrl, type Order } from '../api';
import '../styles/cards.css';
import '../styles/staff.css';
import '../styles/forms.css';
import { VenueNav } from './auth';
import { CupIcon } from './CupIcon';
import { Loader } from './Loader';
import { applyOrderUpdate, waitText } from './staffOrders';

/** Staff screen: create an order (shows a big QR), then mark ready / collected. */
export default function StaffPage() {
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
    api
      .config()
      .then((c) => setBaseUrl(c.publicWebUrl))
      .catch(() => undefined);

    // Live updates: other staff devices, and our own button presses.
    const socket = io({ transports: ['websocket', 'polling'] });
    socket.on('connect', () => {
      setLive(true);
      socket.emit('staff:join');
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
      const order = await api.createOrder(value);
      setLatest(order);
      setOrders((list) => applyOrderUpdate(list, order));
      setNumber('');
    } catch {
      setError('رقم الطلب غير صالح (حروف أو أرقام فقط، حتى 16)');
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

  const preparing = orders.filter((o) => o.status === 'created');
  const ready = orders.filter((o) => o.status === 'ready');

  return (
    <main className="staff" dir="rtl" lang="ar">
      <header className="staff__header">
        <img src="/doori-horizontal-color.svg" alt="دوري" height={36} />
        <span className={`live${live ? ' live--on' : ''}`}>
          <span className="live__dot" aria-hidden="true" />
          {live ? 'متصل' : 'غير متصل'}
        </span>
      </header>
      <VenueNav current="staff" />

      <h1>
        الكاونتر <CupIcon />
      </h1>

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
          <button type="submit" className="btn btn--primary btn--big" disabled={busy || !number.trim()}>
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
          <h2>الطلبات المفتوحة ({orders.length})</h2>
        </div>

        {!loaded && orders.length === 0 ? (
          !error && <Loader />
        ) : orders.length === 0 ? (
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
                  <li key={o.id} className={`card order${o.status === 'ready' ? ' order--ready' : ''}`}>
                    <div className="order__top">
                      <span className="order__number">{o.displayNumber}</span>
                      <span className="order__status">{o.status === 'ready' ? 'جاهز' : 'قيد التحضير'}</span>
                    </div>
                    <p className="muted order__time">
                      {o.status === 'ready' && o.readyAt ? `جاهز ${waitText(o.readyAt, now)}` : waitText(o.createdAt, now)}
                    </p>
                    <div className="order__actions">
                      {o.status === 'created' && (
                        <button type="button" className="btn btn--ready" onClick={() => void act(o, 'ready')}>
                          جاهز
                        </button>
                      )}
                      <button type="button" className="btn" onClick={() => void act(o, 'collected')}>
                        تم التسليم
                      </button>
                    </div>
                    <button type="button" className="btn btn--link order__more" onClick={() => setLatest(o)}>
                      QR
                    </button>
                  </li>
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
