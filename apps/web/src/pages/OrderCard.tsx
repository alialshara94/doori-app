import type { Order } from '../api';
import { waitText } from './staffOrders';

const ICONS = {
  bell: 'M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9M10 20.5a2.2 2.2 0 0 0 4 0',
  check: 'M4.5 12.5l5 5 10-11',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM20 14h.01M14 20h.01',
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="icon" width="1.15em" height="1.15em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={ICONS[name]} />
    </svg>
  );
}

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
