import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import '../styles/cards.css';
import '../styles/forms.css';
import { homeFor } from './auth';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const me = await api.login(email, password);
      window.location.replace(homeFor(me));
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401 && /Too many/.test(err.message)
          ? 'محاولات كثيرة، جرّب بعد قليل'
          : 'الإيميل أو كلمة السر غير صحيحة',
      );
      setBusy(false);
    }
  }

  return (
    <main className="form-page" dir="rtl" lang="ar">
      <img src="/doori-horizontal-color.svg" alt="دوري" height={40} />
      <h1>تسجيل الدخول</h1>
      <form className="card form" onSubmit={onSubmit}>
        <label>
          الإيميل
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
        </label>
        <label>
          كلمة السر
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
        </label>
        {error && (
          <p role="alert" className="form__error">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn--primary btn--big" disabled={busy}>
          {busy ? 'جارٍ الدخول…' : 'دخول'}
        </button>
      </form>
      <p className="muted">
        عندك محل وتريد تستخدم دوري؟ <a href="/request-access">اطلب انضمام</a>
      </p>
    </main>
  );
}
