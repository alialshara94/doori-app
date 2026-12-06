import { withMe } from './testUtils';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '../api';

// No real socket in tests.
const socketHandlers: Record<string, (arg?: unknown) => void> = {};
vi.mock('socket.io-client', () => ({
  io: () => ({
    on: (event: string, cb: (arg?: unknown) => void) => {
      socketHandlers[event] = cb;
    },
    emit: vi.fn(),
    disconnect: vi.fn(),
  }),
}));
vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,AAAA') },
}));

import StaffPage from './StaffPage';

const order = (over: Partial<Order> = {}): Order => ({
  id: '1',
  displayNumber: '47',
  token: 'abcDEF234567',
  status: 'created',
  createdAt: '2026-12-06T08:00:00Z',
  readyAt: null,
  collectedAt: null,
  ...over,
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/config') return Promise.resolve(json({ publicWebUrl: 'https://doori.test' }));
    if (url === '/api/orders/open') return Promise.resolve(json([]));
    if (url === '/api/orders' && init?.method === 'POST') return Promise.resolve(json(order(), 201));
    if (url === '/api/orders/1/ready') return Promise.resolve(json(order({ status: 'ready' }), 201));
    if (url === '/api/orders/1/collected') return Promise.resolve(json(order({ status: 'collected' }), 201));
    return Promise.resolve(new Response('', { status: 404 }));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('StaffPage', () => {
  it('creates an order, shows its QR and lists it', async () => {
    render(withMe(<StaffPage />));
    fireEvent.change(screen.getByLabelText('رقم الطلب'), { target: { value: '47' } });
    fireEvent.click(screen.getByRole('button', { name: 'أنشئ' }));

    expect(await screen.findByAltText('رمز QR للطلب 47')).toBeTruthy();
    expect(screen.getByText('الطلبات المفتوحة (1)')).toBeTruthy();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(post![1].body)).toEqual({ displayNumber: '47' });
  });

  it('does not submit an empty number', () => {
    render(withMe(<StaffPage />));
    expect((screen.getByRole('button', { name: 'أنشئ' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('marks an order ready then collected', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/api/orders/open') return Promise.resolve(json([order()]));
      if (url === '/api/config') return Promise.resolve(json({ publicWebUrl: 'https://doori.test' }));
      if (url === '/api/orders/1/ready' && init?.method === 'POST')
        return Promise.resolve(json(order({ status: 'ready' }), 201));
      if (url === '/api/orders/1/collected') return Promise.resolve(json(order({ status: 'collected' }), 201));
      return Promise.resolve(new Response('', { status: 404 }));
    });
    render(withMe(<StaffPage />));

    fireEvent.click(await screen.findByRole('button', { name: 'جاهز' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'جاهز' })).toBeNull());
    expect(screen.getByText('جاهز', { selector: '.order__status' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'تم التسليم' }));
    await waitFor(() => expect(screen.getByText('ما في طلبات مفتوحة')).toBeTruthy());
  });

  it('reflects live status changes from the socket', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(url === '/api/orders/open' ? json([order()]) : json({ publicWebUrl: 'x' })),
    );
    render(withMe(<StaffPage />));
    await screen.findByText('قيد التحضير', { selector: '.order__status' });
    socketHandlers['order:status'](order({ status: 'ready' }));
    expect(await screen.findByText('جاهز', { selector: '.order__status' })).toBeTruthy();
  });
});
