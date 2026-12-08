import { Component, type ReactNode } from 'react';

const KEY = 'doori:reloaded-at';

/** At most one automatic reload a minute, so a lasting fault cannot loop. */
function mayReload(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
    return true;
  } catch {
    return false; // storage blocked: no way to tell, so leave it to the button
  }
}

/**
 * Without this a failed page leaves a white screen. The usual cause is a new deployment:
 * a tab opened before it asks for page files that no longer exist, and a reload fixes it.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; reload?: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    if (mayReload()) this.reload();
  }

  private reload = () => (this.props.reload ?? (() => window.location.reload()))();

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="page page--customer" dir="rtl" lang="ar">
        <p role="alert">صار خلل بتحميل الصفحة.</p>
        <button type="button" className="btn btn--primary" onClick={this.reload}>
          حدّث الصفحة
        </button>
      </main>
    );
  }
}
