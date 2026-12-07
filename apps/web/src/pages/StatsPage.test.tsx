import { withMe } from './testUtils';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Stats } from '../api';
import StatsPage from './StatsPage';

const none = { attempts: 0, delivered: 0, rate: null, avgLatencyMs: null };
const base: Stats = {
  generatedAt: '2026-12-06T10:00:00.000Z',
  funnel: { orders: 0, scanned: 0, enabled: 0, readyEnabled: 0, delivered: 0 },
  rates: { scan: null, enable: null, reach: null },
  heard: { yes: 0, no: 0 },
  byDevice: {
    ios: { orders: 0, push: none, page: none },
    android: { orders: 0, push: none, page: none },
    huawei: { orders: 0, push: none, page: none },
    other: { orders: 0, push: none, page: none },
  },
};

function mockStats(stats: Stats | 'error') {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve(
        stats === 'error'
          ? new Response('boom', { status: 500 })
          : new Response(JSON.stringify(url.endsWith('/branches') ? [] : stats), { status: 200 }),
      ),
    ),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('StatsPage', () => {
  it('shows a friendly empty state when there are no orders', async () => {
    mockStats(base);
    render(withMe(<StatsPage />));
    expect(await screen.findByText(/لسه ما في طلبات/)).toBeTruthy();
    expect(screen.getAllByText('بانتظار الأرقام').length).toBeGreaterThan(0);
  });

  it('shows the pilot numbers, the verdict and the per-device breakdown', async () => {
    mockStats({
      ...base,
      funnel: { orders: 20, scanned: 14, enabled: 10, readyEnabled: 10, delivered: 10 },
      rates: { scan: 0.7, enable: 10 / 14, reach: 1 },
      heard: { yes: 7, no: 1 },
      byDevice: {
        ...base.byDevice,
        android: {
          orders: 8,
          push: { attempts: 8, delivered: 8, rate: 1, avgLatencyMs: 1200 },
          page: { attempts: 8, delivered: 6, rate: 0.75, avgLatencyMs: 300 },
        },
      },
    });
    render(withMe(<StatsPage />));

    const hero = await screen.findByLabelText('وصول التنبيه');
    expect(within(hero).getAllByText('100%').length).toBeGreaterThan(0);
    expect(within(hero).getByText('ممتاز، نكمل')).toBeTruthy();

    const kpis = screen.getByLabelText('أرقام رئيسية');
    expect(within(kpis).getByText('20')).toBeTruthy();
    expect(within(kpis).getByText('70%')).toBeTruthy();
    expect(within(kpis).getByText('71%')).toBeTruthy(); // 10 / 14

    const android = screen.getByRole('heading', { name: 'أندرويد' }).closest('article')!;
    expect(within(android).getByText('8 من 8 · 1.2 ث')).toBeTruthy();
    expect(within(android).getByText('6 من 8 · 0.3 ث')).toBeTruthy();
  });

  it('warns when reach is below the "stop" line', async () => {
    mockStats({ ...base, funnel: { ...base.funnel, orders: 5, readyEnabled: 5, delivered: 2 }, rates: { scan: 1, enable: 1, reach: 0.4 } });
    render(withMe(<StatsPage />));
    expect(await screen.findByText('نراجع الفكرة')).toBeTruthy();
  });

  it('offers the CSV export', async () => {
    mockStats(base);
    render(withMe(<StatsPage />));
    const link = (await screen.findByRole('link', { name: 'تصدير CSV' })) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/api/stats/events.csv');
  });

  it('shows an error if the server is unreachable', async () => {
    mockStats('error');
    render(withMe(<StatsPage />));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
