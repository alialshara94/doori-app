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
const VENUE = { slug: 'cafe-noor', name: 'مقهى النور', logoUrl: null, welcome: 'أهلاً بك', websiteUrl: null, reviewUrl: 'https://g.page/r/x', instagramUrl: null, phone: null };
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
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...order(), venue: VENUE }), { status: 200 })));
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

function eventCalls(): Array<{ type: string; ok?: boolean }> {
  return vi
    .mocked(fetch)
    .mock.calls.filter(([url]) => String(url).endsWith('/events'))
    .map(([, init]) => JSON.parse((init as RequestInit).body as string));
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

  it('stops after pressing and holding the screen for 2 seconds, not on a short tap', async () => {
    render(<CustomerPage token={TOKEN} />);
    await enable();
    await waitFor(() => expect(handlers['order:status']).toBeTypeOf('function'));
    act(() => handlers['order:status'](order({ status: 'ready' })));
    await waitFor(() => expect(ringer.start).toHaveBeenCalled());
    const target = screen.getByText('طلبك جاهز!');

    vi.useFakeTimers();
    try {
      ringer.stop.mockClear();
      fireEvent.pointerDown(target);
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      fireEvent.pointerUp(target); // let go too early: keeps ringing
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByRole('button', { name: 'استلمت' })).toBeTruthy();

      fireEvent.pointerDown(target);
      act(() => {
        vi.advanceTimersByTime(2100);
      });
      expect(ringer.stop).toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'استلمت' })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops by itself after 30 seconds', async () => {
    render(<CustomerPage token={TOKEN} />);
    await enable();
    await waitFor(() => expect(handlers['order:status']).toBeTypeOf('function'));
    vi.useFakeTimers();
    try {
      act(() => handlers['order:status'](order({ status: 'ready' })));
      expect(ringer.start).toHaveBeenCalled();
      ringer.stop.mockClear();
      act(() => {
        vi.advanceTimersByTime(30_000);
      });
      expect(ringer.stop).toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'استلمت' })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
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

  it('reports scanned once, then enabled and push_permission', async () => {
    sessionStorage.clear();
    render(<CustomerPage token={TOKEN} />);
    await enable();
    const types = eventCalls().map((e) => e.type);
    expect(types.filter((x) => x === 'scanned')).toHaveLength(1);
    expect(eventCalls()).toContainEqual({ type: 'enabled', ok: true });
    expect(eventCalls()).toContainEqual({ type: 'push_permission', ok: true });
  });

  it('reports a denied permission as ok=false', async () => {
    sessionStorage.clear();
    enablePush.mockResolvedValue('denied');
    render(<CustomerPage token={TOKEN} />);
    await enable();
    expect(eventCalls()).toContainEqual({ type: 'push_permission', ok: false });
  });

  it('reports ring_started once, and the answer to "did you hear it?"', async () => {
    sessionStorage.clear();
    render(<CustomerPage token={TOKEN} />);
    await enable();
    await waitFor(() => expect(handlers['order:status']).toBeTypeOf('function'));
    act(() => handlers['order:status'](order({ status: 'ready' })));
    await waitFor(() => expect(ringer.start).toHaveBeenCalled());
    expect(eventCalls().filter((e) => e.type === 'ring_started')).toHaveLength(1);

    fireEvent.click(await screen.findByRole('button', { name: 'استلمت' }));
    expect(await screen.findByText('هل سمعت الرنين؟')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'سمعته' }));
    expect(eventCalls()).toContainEqual({ type: 'customer_heard', ok: true });
    expect(await screen.findByText(/شكراً لك/)).toBeTruthy();
  });

  it('does not ask "did you hear it?" if the alert was never enabled', async () => {
    sessionStorage.clear();
    render(<CustomerPage token={TOKEN} />);
    await screen.findByText('47');
    await waitFor(() => expect(handlers['order:status']).toBeTypeOf('function'));
    act(() => handlers['order:status'](order({ status: 'ready' })));
    fireEvent.click(await screen.findByRole('button', { name: 'استلمت' }));
    expect(screen.queryByText('هل سمعت الرنين؟')).toBeNull();
  });

  it('releases the wake lock once the order is collected', async () => {
    render(<CustomerPage token={TOKEN} />);
    await screen.findByText('47');
    await waitFor(() => expect(handlers['order:status']).toBeTypeOf('function'));
    act(() => handlers['order:status'](order({ status: 'collected' })));
    await waitFor(() => expect(wake.release).toHaveBeenCalled());
  });
});

describe('CustomerPage venue branding', () => {
  it('shows the venue name and welcome message, and the review link after acknowledging', async () => {
    render(<CustomerPage token={TOKEN} />);
    expect(await screen.findByRole('heading', { name: 'مقهى النور' })).toBeTruthy();
    expect(screen.getByText('أهلاً بك')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'قيّم تجربتك' })).toBeNull();

    await enable();
    await waitFor(() => expect(handlers['order:status']).toBeTypeOf('function'));
    act(() => handlers['order:status'](order({ status: 'ready' })));
    fireEvent.click(await screen.findByRole('button', { name: 'استلمت' }));
    const link = await screen.findByRole('link', { name: 'قيّم تجربتك' });
    expect(link.getAttribute('href')).toBe('https://g.page/r/x');
    expect(link.getAttribute('rel')).toContain('noopener');
    // the venue survives the socket update (which carries no venue)
    expect(screen.getByRole('heading', { name: 'مقهى النور' })).toBeTruthy();
  });
});
