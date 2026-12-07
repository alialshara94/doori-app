import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { App } from './App';
import { priceFor } from './pages/billingFormat';

vi.mock('socket.io-client', () => ({ io: () => ({ on: vi.fn(), emit: vi.fn(), disconnect: vi.fn() }) }));

const cashier = {
  id: 'c',
  email: null,
  name: 'سارة',
  role: 'cashier',
  venue: { id: 'v', slug: 'cafe-noor', name: 'مقهى النور' },
  branch: { id: 'b1', name: 'فرع الكرادة' },
};
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('staying signed in', () => {
  let signedIn: boolean;
  const fetchMock = vi.fn((url: string) => {
    if (url.endsWith('/auth/refresh')) {
      signedIn = true;
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return signedIn ? json([]) : json({}, 401);
  });
  beforeEach(() => {
    signedIn = false;
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('renews an expired access token once and repeats the requests', async () => {
    await expect(Promise.all([api.listOpen(), api.branches()])).resolves.toEqual([[], []]);
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
  });
});

describe('cashier', () => {
  it('gets the counter only, and is sent back from a manager page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => json(url.endsWith('/auth/me') ? cashier : url.endsWith('/branches') ? [{ id: 'b1', name: 'فرع الكرادة', blocked: true }] : [])),
    );
    window.history.replaceState(null, '', '/v/cafe-noor/team');
    render(<App />);

    expect(await screen.findByLabelText('رقم الطلب')).toBeTruthy();
    expect(window.location.pathname).toBe('/v/cafe-noor/staff');
    expect(screen.queryByRole('link', { name: 'الإحصاءات' })).toBeNull();
    expect((await screen.findByRole('alert')).textContent).toContain('انتهى اشتراك');
  });
});

describe('payment amount', () => {
  const prices = { baseMonthly: 24_750, extraBranchMonthly: 14_750, yearlyMonths: 10 };
  it('charges a year as ten months, per branch kind', () => {
    expect(priceFor(true, 1, prices)).toBe(24_750);
    expect(priceFor(true, 12, prices)).toBe(247_500);
    expect(priceFor(false, 3, prices)).toBe(44_250);
  });
});
