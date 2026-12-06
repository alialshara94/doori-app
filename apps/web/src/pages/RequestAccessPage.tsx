import { useState, type FormEvent } from 'react';
import { api } from '../api';
import '../styles/cards.css';
import '../styles/forms.css';

export default function RequestAccessPage() {
  const [form, setForm] = useState({ venueName: '', email: '', phone: '', note: '' });
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setState('busy');
    try {
      await api.requestAccess(form);
      setState('sent');
    } catch {
      setState('error');
    }
  }

  return (
    <main className="form-page" dir="rtl" lang="ar">
      <img src="/doori-horizontal-color.svg" alt="دوري" height={40} />
      <div>
        <h1>اطلب انضمام</h1>
        <p className="muted form-page__sub">أخبرنا عن محلك، نراجع الطلب ونفعّل حسابك ونرسل لك بيانات الدخول.</p>
      </div>
      {state === 'sent' ? (
        <div className="card form" role="status">
          <p>
            <strong>وصل طلبك، شكراً لك.</strong>
          </p>
          <p className="muted">نراجعه ونتواصل معك على الإيميل عند الموافقة.</p>
          <a className="btn" href="/login">
            رجوع لتسجيل الدخول
          </a>
        </div>
      ) : (
        <form className="card form" onSubmit={onSubmit}>
          <label>
            اسم المحل
            <input required maxLength={80} value={form.venueName} onChange={set('venueName')} />
          </label>
          <label>
            الإيميل
            <input type="email" required maxLength={254} value={form.email} onChange={set('email')} dir="ltr" />
          </label>
          <label>
            الهاتف (اختياري)
            <input type="tel" maxLength={32} value={form.phone} onChange={set('phone')} dir="ltr" />
          </label>
          <label>
            ملاحظة (اختياري)
            <textarea maxLength={500} rows={3} value={form.note} onChange={set('note')} />
          </label>
          {state === 'error' && (
            <p role="alert" className="form__error">
              تعذّر الإرسال، تأكد من الإيميل وحاول بعد قليل.
            </p>
          )}
          <button type="submit" className="btn btn--primary btn--big" disabled={state === 'busy'}>
            {state === 'busy' ? 'جارٍ الإرسال…' : 'أرسل الطلب'}
          </button>
        </form>
      )}
      <p className="muted">
        عندك حساب؟ <a href="/login">سجّل الدخول</a>
      </p>
    </main>
  );
}
