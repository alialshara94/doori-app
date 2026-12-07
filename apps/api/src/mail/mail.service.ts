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

/** Nodemailer over SMTP: Gmail (app password), Brevo, any provider. No SMTP settings = emails off. */
export function transportFromEnv(env: NodeJS.ProcessEnv = process.env): { transport: MailTransport; from: string } | null {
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
    if (!config) this.logger.warn('SMTP_HOST / SMTP_USER / SMTP_PASS not set: emails are disabled');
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
