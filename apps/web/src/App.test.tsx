import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
vi.mock('socket.io-client', () => ({ io: () => ({ on: vi.fn(), emit: vi.fn(), disconnect: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('renders the venue staff page for the logged-in owner', async () => {
    const me = { id: 'u', email: 'o@x.com', role: 'owner', venue: { id: 'v', slug: 'cafe-noor', name: 'مقهى النور' } };
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(new Response(String(url).endsWith('/auth/me') ? JSON.stringify(me) : '[]', { status: 200 })),
      ),
    );
    render(<App pathname="/v/cafe-noor/staff" />);
    expect(await screen.findByLabelText('رقم الطلب')).toBeTruthy();
    expect(screen.getAllByText(/مقهى النور/).length).toBeGreaterThan(0);
  });

  it('shows the login page on /login', async () => {
    render(<App pathname="/login" />);
    expect(await screen.findByRole('button', { name: 'دخول' })).toBeTruthy();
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
            venue: { slug: 'cafe-noor', name: 'مقهى النور', logoUrl: null, welcome: 'أهلاً بك', websiteUrl: null, reviewUrl: null, instagramUrl: null, phone: null },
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
