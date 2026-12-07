import { Controller, Get } from '@nestjs/common';

@Controller('config')
export class ConfigController {
  /**
   * Base URL that goes inside the QR code. Must be reachable from the
   * customer's phone (a tunnel or the real domain), not just localhost.
   */
  @Get()
  get(): { publicWebUrl: string; googleClientId: string | null } {
    const url = process.env.PUBLIC_WEB_URL ?? process.env.WEB_ORIGIN ?? 'http://localhost:5173';
    // The client id is public by design; it is what shows the Google button.
    return { publicWebUrl: url.replace(/\/+$/, ''), googleClientId: process.env.GOOGLE_CLIENT_ID || null };
  }
}
