import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '../api';

const handlers: Record<string, (arg?: unknown) => void> = {};
const emit = vi.fn();
vi.mock('socket.io-client', () => ({
  io: () => ({
    on: (event: string, cb: (arg?: unknown) => void) => {
      handlers[event] = cb;
    },
    emit,
    disconnect: vi.fn(),
  }),
}));

const ringer = { unlock: vi.fn().mockResolvedValue(true), start: vi.fn(), stop: vi.fn(), ringing: false };
vi.mock('../alerts/ringer', () => ({ createRinger: () => ringer }));
const wake = { acquire: vi.fn().mockResolvedValue(true), release: vi.fn() };
vi.mock('../alerts/wakeLock', () => ({ createWakeLock: () => wake }));
const enablePush = vi.fn();
vi.mock('../alerts/push', () => ({
  enablePush: (...args: unknown[]) => enablePush(...args),
  needsHomeScreenInstall: () => false,
}));

import { CustomerPage } from './CustomerPage';

const TOKEN = 'abcDEF234567';
const order = (over: Partial<Order> = {}): Order => ({
  id: '1',
  displayNumber: '47',
  token: TOKEN,
  status: 'created',
  createdAt: '2026-12-06T08:00:00Z',
  readyAt: null,
  collectedAt: null,
  ...over,
});

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(order()), { status: 200 })));
  vi.stubGlobal('Notification', { requestPermission: vi.fn().mockResolvedValue('granted') });
  enablePush.mockResolvedValue('subscribed');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function enable() {
  fireEvent.click(await screen.findByRole('button', { name: 'فعّل التنبيه' }));
  await screen.findByText(/التنبيه مفعّل/);
}

describe('CustomerPage alerts', () => {
  it('joins the order room over the socket', async () => {
    render(<CustomerPage token={TOKEN} />);
    await screen.findByText('47');
    await waitFor(() => expect(handlers.connect).toBeTypeOf('function'));
    act(() => handlers.connect());
    expect(emit).toHaveBeenCalledWith('order:join', { token: TOKEN });
  });

  it('enabling unlocks sound, holds the screen awake and subscribes to push', async () => {
    render(<CustomerPage token={TOKEN} />);
    await enable();
    expect(ringer.unlock).toHaveBeenCalled();
    expect(wake.acquire).toHaveBeenCalled();
    expect(enablePush).toHaveBeenCalledWith(TOKEN, expect.any(Promise));
    expect(screen.getByText(/سيصلك إشعار/)).toBeTruthy();
  });

  it('rings when the order becomes ready and stops after "استلمت"', async () => {
    render(<CustomerPage token={TOKEN} />);
    await enable();
    expect(ringer.start).not.toHaveBeenCalled();

    await waitFor(() => expect(handlers['order:status']).toBeTypeOf('function'));
    act(() => handlers['order:status'](order({ status: 'ready' })));

    expect(await screen.findByText('طلبك جاهز!')).toBeTruthy();
    await waitFor(() => expect(ringer.start).toHaveBeenCalled());

    ringer.stop.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'استلمت' }));
    expect(ringer.stop).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'استلمت' })).toBeNull();
  });

  it('flashes but does not ring if the customer never enabled the alert', async () => {
    render(<CustomerPage token={TOKEN} />);
    await screen.findByText('47');
    await waitFor(() => expect(handlers['order:status']).toBeTypeOf('function'));
    act(() => handlers['order:status'](order({ status: 'ready' })));

    expect(await screen.findByRole('button', { name: 'استلمت' })).toBeTruthy();
    expect(document.querySelector('.page--ringing')).not.toBeNull();
    expect(ringer.start).not.toHaveBeenCalled();
  });

  it('explains when notifications were denied but sound still works', async () => {
    enablePush.mockResolvedValue('denied');
    render(<CustomerPage token={TOKEN} />);
    await enable();
    expect(screen.getByText(/الإشعارات مرفوضة/)).toBeTruthy();
  });

  it('reports failure when neither sound nor push could be enabled', async () => {
    ringer.unlock.mockResolvedValueOnce(false);
    enablePush.mockResolvedValue('unsupported');
    render(<CustomerPage token={TOKEN} />);
    fireEvent.click(await screen.findByRole('button', { name: 'فعّل التنبيه' }));
    expect(await screen.findByText(/تعذّر التفعيل/)).toBeTruthy();
  });

  it('releases the wake lock once the order is collected', async () => {
    render(<CustomerPage token={TOKEN} />);
    await screen.findByText('47');
    await waitFor(() => expect(handlers['order:status']).toBeTypeOf('function'));
    act(() => handlers['order:status'](order({ status: 'collected' })));
    await waitFor(() => expect(wake.release).toHaveBeenCalled());
  });
});
