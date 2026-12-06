import { Injectable, Logger } from '@nestjs/common';
import { createTransport } from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** The one method of a nodemailer transport we use (so tests can pass a fake). */
export interface MailTransport {
  sendMail(mail: { from: string; to: string; subject: string; text: string; html: string }): Promise<unknown>;
}

const EMAILJS_URL = 'https://api.emailjs.com/api/v1.0/email/send';

/**
 * EmailJS REST API from the server. One template with {{to_email}}, {{subject}} and {{message}}
 * serves every email (the free plan allows 2 templates and 200 requests a month).
 * "Allow EmailJS API for non-browser applications" must be on in the EmailJS account.
 */
export function emailJsTransport(
  keys: { serviceId: string; templateId: string; publicKey: string; privateKey: string },
  fetchImpl: typeof fetch = fetch,
): MailTransport {
  return {
    async sendMail(mail) {
      const res = await fetchImpl(EMAILJS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: keys.serviceId,
          template_id: keys.templateId,
          user_id: keys.publicKey,
          accessToken: keys.privateKey,
          template_params: { to_email: mail.to, subject: mail.subject, message: mail.text },
        }),
      });
      if (!res.ok) throw new Error(`EmailJS ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return undefined;
    },
  };
}

/** EmailJS if its four keys are set, otherwise plain SMTP (Gmail app password, Brevo, ...), otherwise off. */
export function transportFromEnv(env: NodeJS.ProcessEnv = process.env): { transport: MailTransport; from: string } | null {
  const { EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY } = env;
  if (EMAILJS_SERVICE_ID && EMAILJS_TEMPLATE_ID && EMAILJS_PUBLIC_KEY && EMAILJS_PRIVATE_KEY) {
    return {
      transport: emailJsTransport({
        serviceId: EMAILJS_SERVICE_ID,
        templateId: EMAILJS_TEMPLATE_ID,
        publicKey: EMAILJS_PUBLIC_KEY,
        privateKey: EMAILJS_PRIVATE_KEY,
      }),
      from: 'Doori',
    };
  }
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  const port = Number(env.SMTP_PORT ?? 587);
  return {
    transport: createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    }),
    from: env.MAIL_FROM ?? `Doori <${SMTP_USER}>`,
  };
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: { transport: MailTransport; from: string } | null = transportFromEnv()) {
    if (!config) this.logger.warn('No EMAILJS_* or SMTP_* settings: emails are disabled');
  }

  get enabled(): boolean {
    return this.config !== null;
  }

  /** Never throws: a mail problem must not break an approval. Returns true if the mail was handed to the provider. */
  async send(mail: Mail): Promise<boolean> {
    if (!this.config) return false;
    try {
      await this.config.transport.sendMail({
        from: this.config.from,
        ...mail,
        subject: mail.subject.replace(/[\r\n]+/g, ' ').slice(0, 200),
      });
      return true;
    } catch (err) {
      this.logger.warn(`Could not send email to ${mail.to}: ${String(err)}`);
      return false;
    }
  }
}
