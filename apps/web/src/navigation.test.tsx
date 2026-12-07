import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
vi.mock('socket.io-client', () => ({ io: () => ({ on: vi.fn(), emit: vi.fn(), disconnect: vi.fn() }) }));

const me = { id: 'u', email: 'o@x.com', role: 'owner', venue: { id: 'v', slug: 'cafe-noor', name: 'مقهى النور' } };
const venue = { slug: 'cafe-noor', name: 'مقهى النور' };
const fetchMock = vi.fn((url: string) => {
  const body = url.endsWith('/auth/me') ? me : url.endsWith('/venue') ? venue : [];
  return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
});
const meCalls = () => fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/me')).length;

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('in-app navigation', () => {
  it('switches venue tabs without reloading or asking who is logged in again', async () => {
    window.history.replaceState(null, '', '/v/cafe-noor/staff');
    render(<App />);
    expect(await screen.findByLabelText('رقم الطلب')).toBeTruthy();

    const notCancelled = fireEvent.click(screen.getByRole('link', { name: 'إعدادات المحل' }));

    expect(notCancelled).toBe(false); // the browser did not follow the link
    expect(await screen.findByRole('button', { name: 'احفظ' })).toBeTruthy();
    expect(window.location.pathname).toBe('/v/cafe-noor/settings');
    expect(meCalls()).toBe(1);
  });

  it('follows the back button', async () => {
    window.history.replaceState(null, '', '/login');
    render(<App />);
    fireEvent.click(await screen.findByRole('link', { name: 'اطلب انضمام' }));
    expect(window.location.pathname).toBe('/request-access');

    window.history.back();

    expect(await screen.findByRole('button', { name: 'دخول' })).toBeTruthy();
  });
});
