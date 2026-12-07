import { useState, type FormEvent } from 'react';
import { api, ApiError, type GoogleResult, type Me } from '../api';
import '../styles/cards.css';
import '../styles/forms.css';
import { navigate } from '../nav';
import { homeFor } from './auth';
import { CupIcon } from './CupIcon';
import { GoogleSignIn } from './GoogleSignIn';
import { rememberGoogleEmail } from './googleEmail';
import { PasswordField } from './PasswordField';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function enter(me: Me) {
    const home = homeFor(me);
    if (home === '/login') {
      setError('هذا الحساب غير مرتبط بمحل');
      setBusy(false);
    } else navigate(home, { replace: true });
  }

  function onGoogle(result: GoogleResult) {
    setError(null);
    if (result.status === 'ok') enter(result.me);
    else if (result.status === 'pending') setError('طلبك وصل وينتظر موافقة الإدارة.');
    else {
      rememberGoogleEmail(result.email);
      navigate('/request-access');
    }
  }

  const onGoogleError = (err: unknown) =>
    setError(
      err instanceof ApiError && err.status === 403
        ? 'هذا الإيميل يدخل بكلمة السر، مو بكوكل'
        : 'تعذّر الدخول بكوكل، جرّب بكلمة السر',
    );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      enter(await api.login(email, password));
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401 && /Too many/.test(err.message)
          ? 'محاولات كثيرة، جرّب بعد قليل'
          : 'بيانات الدخول غير صحيحة',
      );
      setBusy(false);
    }
  }

  return (
    <main className="form-page" dir="rtl" lang="ar">
      <img src="/doori-horizontal-color.svg" alt="دوري" height={40} />
      <div>
        <h1>أهلاً بك <CupIcon /></h1>
        <p className="muted form-page__sub">سجّل الدخول لتتابع طلبات محلك.</p>
      </div>
      <GoogleSignIn onResult={onGoogle} onError={onGoogleError} />
      <form className="card form" onSubmit={onSubmit}>
        <label>
          الإيميل أو اسم المستخدم
          <input type="text" autoComplete="username" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
        </label>
        <PasswordField value={password} onChange={setPassword} />
        <small className="muted">الكاشير يكتب رمزه (PIN) بخانة كلمة السر.</small>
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
