import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './LoginPage';
import RequestAccessPage from './RequestAccessPage';

const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
let press: ((response: { credential: string }) => void) | undefined;

function fakeGoogle() {
  window.google = {
    accounts: {
      id: {
        initialize: (options) => {
          press = options.callback;
        },
        renderButton: (parent) => {
          parent.textContent = 'google-button';
        },
      },
    },
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete window.google;
  press = undefined;
  window.history.replaceState(null, '', '/');
});

describe('Sign in with Google', () => {
  it('shows no button while the server has no client id', async () => {
    fakeGoogle();
    const fetchMock = vi.fn(() => json({ publicWebUrl: 'x', googleClientId: null }));
    vi.stubGlobal('fetch', fetchMock);
    render(<LoginPage />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByText('google-button')).toBeNull();
  });

  it('sends a new person to the join form with the email filled in', async () => {
    fakeGoogle();
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        json(url.endsWith('/config') ? { googleClientId: 'client-1' } : { status: 'unknown', email: 'new@gmail.com' }),
      ),
    );
    render(<LoginPage />);
    expect(await screen.findByText('google-button')).toBeTruthy();

    press!({ credential: 'token' });
    await waitFor(() => expect(window.location.pathname).toBe('/request-access'));
    cleanup();
    render(<RequestAccessPage />);

    expect((screen.getByLabelText('الإيميل') as HTMLInputElement).value).toBe('new@gmail.com');
    expect(window.location.search).toBe('');
  });
});
