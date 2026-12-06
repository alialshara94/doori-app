import { emailJsTransport, MailService, transportFromEnv, type MailTransport } from './mail.service.js';
import { accessRequestMail, approvedMail, escapeHtml } from './templates.js';

const fakeTransport = (fail = false) => {
  const sent: unknown[] = [];
  const transport: MailTransport = {
    sendMail: (mail) => {
      if (fail) return Promise.reject(new Error('smtp down'));
      sent.push(mail);
      return Promise.resolve({});
    },
  };
  return { transport, sent };
};

describe('MailService', () => {
  const mail = { to: 'a@b.co', subject: 'x\r\nBcc: evil@x.co', text: 't', html: 'h' };

  it('is disabled without SMTP settings and sends nothing', async () => {
    const service = new MailService(null);
    expect(service.enabled).toBe(false);
    await expect(service.send(mail)).resolves.toBe(false);
  });

  it('sends through the transport and strips newlines from the subject', async () => {
    const { transport, sent } = fakeTransport();
    const service = new MailService({ transport, from: 'Doori <d@x.co>' });
    await expect(service.send(mail)).resolves.toBe(true);
    expect(sent[0]).toMatchObject({ from: 'Doori <d@x.co>', to: 'a@b.co', subject: 'x Bcc: evil@x.co' });
  });

  it('never throws when the provider fails', async () => {
    const { transport } = fakeTransport(true);
    await expect(new MailService({ transport, from: 'd@x.co' }).send(mail)).resolves.toBe(false);
  });
});

describe('mail templates', () => {
  it('escapes everything that came from the public form', () => {
    const m = accessRequestMail('admin@x.co', { venueName: '<img src=x onerror=alert(1)>', email: 'a@b.co', phone: null, note: '"><script>' }, 'http://x/admin');
    expect(m.html).not.toContain('<img');
    expect(m.html).not.toContain('<script>');
    expect(m.html).toContain('&lt;img');
  });

  it('puts the login details in the approval mail', () => {
    const m = approvedMail('o@x.co', 'مقهى', 'Temp1234abcd', 'http://x/login');
    expect(m.text).toContain('Temp1234abcd');
    expect(m.html).toContain('http://x/login');
    expect(escapeHtml('a&b')).toBe('a&amp;b');
  });
});

describe('EmailJS transport', () => {
  const keys = { serviceId: 'svc', templateId: 'tpl', publicKey: 'pub', privateKey: 'priv' };
  const mail = { from: 'Doori', to: 'a@b.co', subject: 'Hi', text: 'Body', html: '<p>Body</p>' };

  it('posts the template params with the private key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('OK', { status: 200 }));
    await emailJsTransport(keys, fetchMock).sendMail(mail);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.emailjs.com/api/v1.0/email/send');
    expect(JSON.parse(init.body)).toEqual({
      service_id: 'svc',
      template_id: 'tpl',
      user_id: 'pub',
      accessToken: 'priv',
      template_params: { to_email: 'a@b.co', subject: 'Hi', message: 'Body' },
    });
  });

  it('throws with the reason when EmailJS refuses (e.g. non-browser access is off)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('API calls are disabled for non-browser applications', { status: 403 }));
    await expect(emailJsTransport(keys, fetchMock).sendMail(mail)).rejects.toThrow(/403.*non-browser/);
  });

  it('is chosen by env: EmailJS first, then SMTP, else off', () => {
    const emailjs = { EMAILJS_SERVICE_ID: 's', EMAILJS_TEMPLATE_ID: 't', EMAILJS_PUBLIC_KEY: 'p', EMAILJS_PRIVATE_KEY: 'k' };
    expect(transportFromEnv(emailjs)?.from).toBe('Doori');
    expect(transportFromEnv({ SMTP_HOST: 'h', SMTP_USER: 'u@x.co', SMTP_PASS: 'p' })?.from).toContain('u@x.co');
    expect(transportFromEnv({ EMAILJS_SERVICE_ID: 's' })).toBeNull();
  });
});
