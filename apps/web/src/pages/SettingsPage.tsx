import { useEffect, useState, type FormEvent } from 'react';
import { api, type Venue } from '../api';
import '../styles/cards.css';
import '../styles/forms.css';
import '../styles/staff.css';
import { ME_CHANGED } from '../nav';
import { VenueNav } from './auth';

type Form = Omit<Venue, 'slug'>;
const EMPTY: Form = { name: '', logoUrl: '', welcome: '', websiteUrl: '', reviewUrl: '', instagramUrl: '', phone: '' };

/** The venue edits what its customers see on their order page. */
export default function SettingsPage() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [state, setState] = useState<'loading' | 'idle' | 'saving' | 'saved' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    api
      .getVenue()
      .then((v) =>
        setForm({
          name: v.name,
          logoUrl: v.logoUrl ?? '',
          welcome: v.welcome ?? '',
          websiteUrl: v.websiteUrl ?? '',
          reviewUrl: v.reviewUrl ?? '',
          instagramUrl: v.instagramUrl ?? '',
          phone: v.phone ?? '',
        }),
      )
      .then(() => setState('idle'))
      .catch(() => {
        setMessage('تعذّر تحميل الإعدادات');
        setState('error');
      });
  }, []);

  const set = (key: keyof Form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setState('idle');
  };

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setState('saving');
    try {
      await api.updateVenue({ ...form });
      setState('saved');
      window.dispatchEvent(new Event(ME_CHANGED));
    } catch {
      setMessage('تأكد أن الروابط تبدأ بـ https:// وأن الاسم غير فارغ');
      setState('error');
    }
  }

  return (
    <main className="staff" dir="rtl" lang="ar">
      <header className="staff__header">
        <img src="/doori-horizontal-color.svg" alt="دوري" height={36} />
      </header>
      <VenueNav current="settings" />
      <h1>إعدادات المحل</h1>

      <form className="card form" onSubmit={onSave}>
        <fieldset>
          <legend>هوية المحل</legend>
        <label>
          اسم المحل
          <input required maxLength={80} value={form.name} onChange={set('name')} />
        </label>
        <label>
          رابط الشعار (صورة)
          <input type="url" maxLength={500} placeholder="https://..." value={form.logoUrl ?? ''} onChange={set('logoUrl')} dir="ltr" />
        </label>
        </fieldset>
        <fieldset>
          <legend>رسالة للزبون</legend>
        <label>
          رسالة ترحيب للزبون
          <textarea maxLength={280} rows={3} value={form.welcome ?? ''} onChange={set('welcome')} />
          <small>{(form.welcome ?? '').length} / 280</small>
        </label>
        </fieldset>
        <fieldset>
          <legend>روابط وتواصل (تظهر بعد استلام الطلب)</legend>
        <label>
          رابط التقييم (قوقل مثلاً)
          <input type="url" maxLength={500} placeholder="https://..." value={form.reviewUrl ?? ''} onChange={set('reviewUrl')} dir="ltr" />
        </label>
        <label>
          حساب إنستغرام
          <input type="url" maxLength={500} placeholder="https://instagram.com/..." value={form.instagramUrl ?? ''} onChange={set('instagramUrl')} dir="ltr" />
        </label>
        <label>
          الموقع الإلكتروني
          <input type="url" maxLength={500} placeholder="https://..." value={form.websiteUrl ?? ''} onChange={set('websiteUrl')} dir="ltr" />
        </label>
        <label>
          هاتف المحل
          <input type="tel" maxLength={32} value={form.phone ?? ''} onChange={set('phone')} dir="ltr" />
        </label>

        </fieldset>

        <section className="preview" aria-label="معاينة ما يراه الزبون">
          <small>هكذا يراه الزبون</small>
          {form.logoUrl ? <img src={form.logoUrl} alt="" /> : null}
          <strong>{form.name || 'اسم المحل'}</strong>
          {form.welcome ? <p>{form.welcome}</p> : null}
        </section>

        {state === 'error' && (
          <p role="alert" className="form__error">
            {message}
          </p>
        )}
        {state === 'saved' && (
          <p role="status" className="form__ok">
            تم الحفظ ✓
          </p>
        )}
        <button type="submit" className="btn btn--primary btn--big" disabled={state === 'saving' || state === 'loading'}>
          {state === 'saving' ? 'جارٍ الحفظ…' : 'احفظ'}
        </button>
      </form>
    </main>
  );
}
