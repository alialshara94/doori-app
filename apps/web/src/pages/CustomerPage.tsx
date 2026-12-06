import { useEffect, useState } from 'react';
import { api, type Order, type OrderStatus } from '../api';

const STATUS_TEXT: Record<OrderStatus, string> = {
  created: 'طلبك قيد التحضير',
  ready: 'طلبك جاهز!',
  collected: 'تم الاستلام',
};

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; order: Order };

/**
 * Customer page /o/:token. Prompt 1 = skeleton only: shows the order number
 * and status. Alerts (sound, push, wake lock) come in prompt 3.
 */
export function CustomerPage({ token }: { token: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    api
      .orderByToken(token)
      .then((order) => !cancelled && setState({ kind: 'ok', order }))
      .catch(() => !cancelled && setState({ kind: 'error' }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main className="page page--customer" dir="rtl" lang="ar">
      {state.kind === 'loading' && <p className="muted">جارٍ التحميل…</p>}
      {state.kind === 'error' && <p>لم نجد هذا الطلب.</p>}
      {state.kind === 'ok' && (
        <>
          <p className="muted">رقم طلبك</p>
          <div className="order-number">{state.order.displayNumber}</div>
          <p className={`status${state.order.status === 'ready' ? ' status--ready' : ''}`}>
            {STATUS_TEXT[state.order.status]}
          </p>
        </>
      )}
    </main>
  );
}
