import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('renders the staff page on /staff', () => {
    render(<App pathname="/staff" />);
    expect(screen.getByRole('heading', { name: 'شاشة الموظف' })).toBeTruthy();
  });

  it('renders the customer page with the order number and status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: 'x',
            displayNumber: '47',
            token: 'abcDEF234567',
            status: 'created',
            createdAt: new Date().toISOString(),
            readyAt: null,
            collectedAt: null,
          }),
          { status: 200 },
        ),
      ),
    );

    render(<App pathname="/o/abcDEF234567" />);

    expect(await screen.findByText('47')).toBeTruthy();
    expect(screen.getByText('طلبك قيد التحضير')).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith('/api/orders/by-token/abcDEF234567', expect.anything());
  });

  it('shows a not-found message for an unknown token', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 404 })));
    render(<App pathname="/o/abcDEF234567" />);
    expect(await screen.findByText('لم نجد هذا الطلب.')).toBeTruthy();
  });
});
