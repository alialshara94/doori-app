import type { Mail } from './mail.service.js';

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const wrap = (body: string): string =>
  `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;color:#102A43;max-width:480px;margin:auto;padding:16px">${body}<p style="color:#4E5C66;font-size:12px">دوري — خدمة تنبيه الطلبات</p></div>`;

const button = (href: string, label: string): string =>
  `<p><a href="${escapeHtml(href)}" style="display:inline-block;background:#102A43;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:bold">${escapeHtml(label)}</a></p>`;

/** To the system admin when a venue asks to join. Values come from a public form: always escaped. */
export function accessRequestMail(
  to: string,
  req: { venueName: string; email: string; phone: string | null; note: string | null },
  adminUrl: string,
): Mail {
  const lines = [`المحل: ${req.venueName}`, `الإيميل: ${req.email}`, req.phone ? `الهاتف: ${req.phone}` : '', req.note ? `ملاحظة: ${req.note}` : ''].filter(Boolean);
  return {
    to,
    subject: `طلب انضمام جديد: ${req.venueName}`,
    text: `${lines.join('\n')}\n\nللمراجعة: ${adminUrl}`,
    html: wrap(`<h2>طلب انضمام جديد</h2>${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}${button(adminUrl, 'افتح صفحة المدير')}`),
  };
}

/** To the venue owner once the account exists. */
export function approvedMail(to: string, venueName: string, tempPassword: string, loginUrl: string): Mail {
  return {
    to,
    subject: `تمت الموافقة: حساب ${venueName} على دوري`,
    text: `تمت الموافقة على ${venueName}.\nالإيميل: ${to}\nكلمة السر المؤقتة: ${tempPassword}\nالدخول: ${loginUrl}`,
    html: wrap(
      `<h2>أهلاً بك في دوري</h2><p>تمت الموافقة على <b>${escapeHtml(venueName)}</b>.</p><p>الإيميل: <b dir="ltr">${escapeHtml(to)}</b></p><p>كلمة السر المؤقتة: <b dir="ltr">${escapeHtml(tempPassword)}</b></p>${button(loginUrl, 'تسجيل الدخول')}`,
    ),
  };
}
