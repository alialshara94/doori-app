import type { Order } from '../api';
import { Icon } from './Icon';
import { waitText } from './staffOrders';

/** One open order, drawn as a small ticket: number and status above the tear line, actions below. */
export function OrderCard({
  order,
  now,
  onAct,
  onShowQr,
}: {
  order: Order;
  now: number;
  onAct: (action: 'ready' | 'collected') => void;
  onShowQr: () => void;
}) {
  const ready = order.status === 'ready';
  return (
    <li className={`card order${ready ? ' order--ready' : ''}`}>
      <div className="order__top">
        <div className="order__id">
          <span className="order__label">رقم الطلب</span>
          <span className={`order__number${order.displayNumber.length > 4 ? ' order__number--long' : ''}`}>
            {order.displayNumber}
          </span>
        </div>
        <div className="order__meta">
          <span className="order__status">{ready ? 'جاهز' : 'قيد التحضير'}</span>
          <p className="order__time">
            <Icon name="clock" />
            {ready && order.readyAt ? `جاهز ${waitText(order.readyAt, now)}` : waitText(order.createdAt, now)}
          </p>
        </div>
      </div>

      <div className="order__actions">
        {!ready && (
          <button type="button" className="btn btn--ready order__main" onClick={() => onAct('ready')}>
            <Icon name="bell" />
            جاهز
          </button>
        )}
        <button type="button" className={`btn order__done${ready ? ' btn--primary order__main' : ''}`} onClick={() => onAct('collected')}>
          <Icon name="check" />
          تم التسليم
        </button>
        <button type="button" className="btn order__qr" onClick={onShowQr} aria-label={`رمز QR للطلب ${order.displayNumber}`} title="رمز QR">
          <Icon name="qr" />
        </button>
      </div>
    </li>
  );
}
