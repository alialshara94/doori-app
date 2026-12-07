import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { api, type CustomerOrder, type Order, type OrderStatus, type Venue } from '../api';
import { createRinger } from '../alerts/ringer';
import { enablePush, needsHomeScreenInstall, type PushResult } from '../alerts/push';
import { createWakeLock } from '../alerts/wakeLock';
import { Loader } from './Loader';

const STATUS_TEXT: Record<OrderStatus, string> = {
  created: 'طلبك قيد التحضير',
  ready: 'طلبك جاهز!',
  collected: 'تم الاستلام',
};

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; order: CustomerOrder };
type AlertState = 'off' | 'busy' | 'on' | 'failed';

/**
 * Customer page /o/:token. The "enable alert" tap unlocks sound, keeps the
 * screen awake, and subscribes to Web Push. When staff press "ready" the
 * phone rings (sound + coral flash + vibration) until the customer taps
 * "استلمت". Web Push covers the case where this page is closed or locked.
 */
function BellIcon() {
  return (
    <svg className="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

const AUTO_STOP_MS = 30_000;
const HOLD_MS = 2000;

export function CustomerPage({ token }: { token: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [alert, setAlert] = useState<AlertState>('off');
  const [push, setPush] = useState<PushResult | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [heard, setHeard] = useState<boolean | null>(null);
  const [hold, setHold] = useState<{ x: number; y: number; left: number } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const rangFor = useRef<string | null>(null);
  const [ringer] = useState(createRinger);
  const [wakeLock] = useState(createWakeLock);

  const order = state.kind === 'ok' ? state.order : null;
  const isReady = order?.status === 'ready';
  const flashing = isReady && !acknowledged;
  const ringing = flashing && alert === 'on';

  const refresh = useCallback(
    () =>
      api
        .orderByToken(token)
        .then((o) => setState({ kind: 'ok', order: o }))
        .catch(() => setState((s) => (s.kind === 'ok' ? s : { kind: 'error' }))),
    [token],
  );

  // Pilot metric: this order's QR was opened (once per browser tab).
  useEffect(() => {
    const key = `doori:scanned:${token}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      // storage blocked: report anyway
    }
    void api.trackEvent(token, { type: 'scanned' });
  }, [token]);

  // Initial load + live updates. The socket client is loaded on demand.
  useEffect(() => {
    let closed = false;
    let disconnect: (() => void) | undefined;
    void refresh();

    void import('socket.io-client').then(({ io }) => {
      if (closed) return;
      const socket = io();
      socket.on('connect', () => {
        socket.emit('order:join', { token });
        void refresh(); // catch up on anything missed while offline
      });
      socket.on('order:status', (o: Order) =>
        setState((s) => (s.kind === 'ok' ? { kind: 'ok', order: { ...s.order, ...o } } : s)),
      );
      disconnect = () => socket.disconnect();
    });

    // A locked phone may have missed the socket event: re-check when it wakes.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      closed = true;
      disconnect?.();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [token, refresh]);

  // Ring while the order is ready and not yet acknowledged.
  useEffect(() => {
    if (ringing && rangFor.current !== token) {
      rangFor.current = token;
      void api.trackEvent(token, { type: 'ring_started', channel: 'page' });
    }
    if (ringing) ringer.start();
    else ringer.stop();
    return () => ringer.stop();
  }, [ringing, ringer, token]);

  // Never ring forever: stop by itself after a short while.
  useEffect(() => {
    if (!ringing) return;
    const timer = setTimeout(() => setAcknowledged(true), AUTO_STOP_MS);
    return () => clearTimeout(timer);
  }, [ringing]);

  // Let the screen sleep again once the order is done.
  useEffect(() => {
    if (order?.status === 'collected') wakeLock.release();
  }, [order?.status, wakeLock]);
  useEffect(() => () => wakeLock.release(), [wakeLock]);

  async function onEnable() {
    setAlert('busy');
    // Must be called synchronously inside the tap (iOS requirement).
    const permission =
      'Notification' in window ? Notification.requestPermission() : Promise.resolve<NotificationPermission>('denied');
    const [audio, , pushResult] = await Promise.all([ringer.unlock(), wakeLock.acquire(), enablePush(token, permission)]);
    const works = audio || pushResult === 'subscribed';
    setPush(pushResult);
    setAlert(works ? 'on' : 'failed');
    if (pushResult === 'subscribed' || pushResult === 'denied') {
      void api.trackEvent(token, { type: 'push_permission', ok: pushResult === 'subscribed' });
    }
    void api.trackEvent(token, { type: 'enabled', ok: works });
  }

  function onHeard(value: boolean) {
    setHeard(value);
    void api.trackEvent(token, { type: 'customer_heard', ok: value });
  }

  function cancelHold() {
    if (holdTimer.current) clearInterval(holdTimer.current);
    holdTimer.current = null;
    setHold(null);
  }

  // Press and hold anywhere for 2 seconds to silence the ring.
  function startHold(e: PointerEvent<HTMLElement>) {
    if (!flashing || holdTimer.current) return;
    const started = Date.now();
    setHold({ x: e.clientX, y: e.clientY, left: Math.ceil(HOLD_MS / 1000) });
    holdTimer.current = setInterval(() => {
      const remaining = HOLD_MS - (Date.now() - started);
      if (remaining <= 0) {
        cancelHold();
        onAcknowledge();
      } else {
        setHold((h) => (h ? { ...h, left: Math.ceil(remaining / 1000) } : h));
      }
    }, 100);
  }

  useEffect(() => () => {
    if (holdTimer.current) clearInterval(holdTimer.current);
  }, []);

  function onAcknowledge() {
    ringer.stop();
    setAcknowledged(true);
  }

  return (
    <main
      className={`page page--customer${flashing ? ' page--ringing' : ''}`}
      dir="rtl"
      lang="ar"
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
    >
      {hold && (
        <div className="hold" style={{ left: Math.min(Math.max(hold.x, 48), window.innerWidth - 48), top: Math.min(Math.max(hold.y, 48), window.innerHeight - 48), ['--hold-ms' as string]: `${HOLD_MS}ms` }} aria-hidden="true">
          <svg viewBox="0 0 100 100">
            <circle className="hold__track" cx="50" cy="50" r="42" />
            <circle className="hold__fill" cx="50" cy="50" r="42" />
          </svg>
          <span>{hold.left}</span>
        </div>
      )}
      {order ? (
        <VenueHeader venue={order.venue} />
      ) : (
        <img className="brand" src="/doori-horizontal-color.svg" alt="دوري" height={34} />
      )}
      {state.kind === 'loading' && <Loader />}
      {state.kind === 'error' && <p>لم نجد هذا الطلب.</p>}

      {order && (
        <>
          <section className={`ticket${isReady ? ' ticket--ready' : ''}`} aria-label="طلبك">
            <p className="ticket__label">رقم طلبك</p>
            <div className="order-number">{order.displayNumber}</div>
            <p className={`status${isReady ? ' status--ready' : ''}`} role="status">
              <span className="status__dot" aria-hidden="true" />
              {STATUS_TEXT[order.status]}
            </p>
          </section>

          {order.venue.welcome && !flashing && <p className="welcome">{order.venue.welcome}</p>}

          {flashing && (
            <button type="button" className="btn btn--ring" onClick={onAcknowledge}>
              استلمت
            </button>
          )}
          {flashing && alert === 'on' && <p className="muted">أو اضغط مطولاً على الشاشة لإيقاف الرنين</p>}

          {acknowledged && alert === 'on' && (
            <div className="card" role="group" aria-label="سؤال سريع">
              {heard === null ? (
                <>
                  <p>هل سمعت الرنين؟</p>
                  <div className="card__actions">
                    <button type="button" className="btn btn--primary" onClick={() => onHeard(true)}>
                      سمعته
                    </button>
                    <button type="button" className="btn" onClick={() => onHeard(false)}>
                      ما سمعته
                    </button>
                  </div>
                </>
              ) : (
                <p>شكراً لك! رأيك يساعدنا نحسّن التجربة.</p>
              )}
            </div>
          )}

          {order.status === 'created' && alert !== 'on' && (
            <>
              <button type="button" className="btn btn--primary btn--big" onClick={() => void onEnable()} disabled={alert === 'busy'}>
                <BellIcon />
              {alert === 'busy' ? 'جارٍ التفعيل…' : 'فعّل التنبيه'}
              </button>
              <p className="muted hint">اضغط الزر وارتاح، هاتفك يرن لما يجهز طلبك.</p>
              {needsHomeScreenInstall() && (
                <p className="hint">
                  على الآيفون: اضغط زر المشاركة ثم "إضافة إلى الشاشة الرئيسية"، وافتح الرابط منها حتى يصلك التنبيه والشاشة مقفلة.
                </p>
              )}
              {alert === 'failed' && <p className="hint">تعذّر التفعيل. ابقَ في هذه الصفحة وسننادي رقمك.</p>}
            </>
          )}

          {order.status === 'created' && alert === 'on' && (
            <div className="hint" role="status">
              <p className="hint__ok"><CheckIcon /> التنبيه مفعّل. اترك هذه الصفحة مفتوحة.</p>
              {push === 'subscribed' ? (
                <p className="muted">وإذا قفلت الشاشة سيصلك إشعار أيضاً.</p>
              ) : (
                <p className="muted">
                  {push === 'denied'
                    ? 'الإشعارات مرفوضة، فالرنين يعمل والصفحة مفتوحة فقط.'
                    : 'الرنين يعمل والصفحة مفتوحة فقط.'}
                </p>
              )}
            </div>
          )}
          {(acknowledged || order.status === 'collected') && <VenueLinks venue={order.venue} />}
        </>
      )}
      {order && (
        <footer className="powered">
          <img src="/doori-horizontal-color.svg" alt="دوري" height={18} /> <span>خدمة تنبيه الطلبات</span>
        </footer>
      )}
    </main>
  );
}

/** Venue logo (or just its name) at the top of the customer page. */
function VenueHeader({ venue }: { venue: Venue }) {
  return (
    <header className="venue-head">
      {venue.logoUrl ? <img src={venue.logoUrl} alt={venue.name} referrerPolicy="no-referrer" /> : null}
      <h1>{venue.name}</h1>
    </header>
  );
}

/** Marketing links the venue chose: review, instagram, website, phone. */
function VenueLinks({ venue }: { venue: Venue }) {
  const links = [
    venue.reviewUrl && { href: venue.reviewUrl, label: 'قيّم تجربتك' },
    venue.instagramUrl && { href: venue.instagramUrl, label: 'تابعنا على إنستغرام' },
    venue.websiteUrl && { href: venue.websiteUrl, label: 'موقعنا' },
    venue.phone && { href: `tel:${venue.phone.replace(/[^\d+]/g, '')}`, label: `اتصل بنا ${venue.phone}` },
  ].filter((l): l is { href: string; label: string } => Boolean(l));
  if (links.length === 0) return null;
  return (
    <nav className="venue-links" aria-label="روابط المحل">
      {links.map((l) => (
        <a key={l.href} className="btn" href={l.href} target="_blank" rel="noopener noreferrer">
          {l.label}
        </a>
      ))}
    </nav>
  );
}
