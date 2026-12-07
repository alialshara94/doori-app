import { useEffect, useRef, useState } from 'react';
import { api, type GoogleResult } from '../api';

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
      renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

let loading: Promise<GoogleIdentity> | null = null;

/** Google's script is fetched only on the pages that show the button, never on the customer page. */
function loadGoogle(): Promise<GoogleIdentity> {
  if (window.google) return Promise.resolve(window.google);
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => (window.google ? resolve(window.google) : reject(new Error('Google script failed')));
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('Google script failed'));
    };
    document.head.append(script);
  });
  return loading;
}

/** Google's own button. Renders nothing until the server has a Google client id. */
export function GoogleSignIn({ onResult, onError }: { onResult: (result: GoogleResult) => void; onError: (err: unknown) => void }) {
  const [clientId, setClientId] = useState<string | null>(null);
  const target = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onResult, onError });
  handlers.current = { onResult, onError };

  useEffect(() => {
    let cancelled = false;
    api
      .config()
      .then((config) => !cancelled && setClientId(config?.googleClientId ?? null))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    loadGoogle()
      .then((google) => {
        const el = target.current;
        if (cancelled || !el) return;
        google.accounts.id.initialize({
          client_id: clientId,
          callback: ({ credential }) =>
            void api
              .googleLogin(credential)
              .then((result) => handlers.current.onResult(result))
              .catch((err) => handlers.current.onError(err)),
        });
        // Google accepts a width between 200 and 400 pixels.
        const width = Math.min(400, Math.max(200, el.clientWidth || 320));
        google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'ar', width });
      })
      .catch((err) => handlers.current.onError(err));
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  if (!clientId) return null;
  return (
    <div className="google">
      <div ref={target} className="google__button" />
      <span className="google__or">أو</span>
    </div>
  );
}
