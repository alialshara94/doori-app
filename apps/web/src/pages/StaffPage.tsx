import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { io } from 'socket.io-client';
import { api, customerUrl, type Order } from '../api';
import { applyOrderUpdate } from './staffOrders';

/** Staff screen: create an order (shows a big QR), then mark ready / collected. */
export default function StaffPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [baseUrl, setBaseUrl] = useState(window.location.origin);
  const [number, setNumber] = useState('');
  const [latest, setLatest] = useState<Order | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);

  const load = useCallback(() => {
    api
      .listOpen()
      .then(setOrders)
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

  return (
    <main className="page staff" dir="rtl" lang="ar">
      <header className="staff__header">
        <img src="/doori-horizontal-color.svg" alt="دوري" height={40} />
        <span className={`live${live ? ' live--on' : ''}`}>{live ? 'متصل' : 'غير متصل'}</span>
      </header>

      <form className="staff__create" onSubmit={onCreate}>
        <input
          aria-label="رقم الطلب"
          placeholder="رقم الطلب"
          inputMode="numeric"
          autoComplete="off"
          maxLength={16}
          value={number}
          onChange={(e) => setNumber(e.target.value)}
        />
        <button type="submit" className="btn btn--primary" disabled={busy || !number.trim()}>
          أنشئ
        </button>
      </form>

      {error && (
        <p role="alert" className="staff__error">
          {error}
        </p>
      )}

      {latest && (
        <section className="staff__qr" aria-label="رمز الطلب">
          <p className="muted">اطلب من الزبون مسح الرمز</p>
          <div className="order-number order-number--sm">{latest.displayNumber}</div>
          {qr ? <img src={qr} alt={`رمز QR للطلب ${latest.displayNumber}`} width={320} height={320} /> : <p>…</p>}
          <button type="button" className="btn" onClick={() => setLatest(null)}>
            إغلاق
          </button>
        </section>
      )}

      <section className="staff__list" aria-label="الطلبات المفتوحة">
        <h2>الطلبات المفتوحة ({orders.length})</h2>
        {orders.length === 0 && <p className="muted">لا توجد طلبات مفتوحة.</p>}
        <ul>
          {orders.map((o) => (
            <li key={o.id} className={`row${o.status === 'ready' ? ' row--ready' : ''}`}>
              <span className="row__number">{o.displayNumber}</span>
              <span className="row__status">{o.status === 'ready' ? 'جاهز' : 'قيد التحضير'}</span>
              <span className="row__actions">
                {o.status === 'created' && (
                  <button type="button" className="btn btn--ready" onClick={() => void act(o, 'ready')}>
                    جاهز
                  </button>
                )}
                <button type="button" className="btn" onClick={() => void act(o, 'collected')}>
                  تم التسليم
                </button>
                <button type="button" className="btn btn--link" onClick={() => setLatest(o)}>
                  QR
                </button>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
