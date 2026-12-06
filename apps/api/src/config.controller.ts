import { Controller, Get } from '@nestjs/common';

@Controller('config')
export class ConfigController {
  /**
   * Base URL that goes inside the QR code. Must be reachable from the
   * customer's phone (a tunnel or the real domain), not just localhost.
   */
  @Get()
  get(): { publicWebUrl: string } {
    const url = process.env.PUBLIC_WEB_URL ?? process.env.WEB_ORIGIN ?? 'http://localhost:5173';
    return { publicWebUrl: url.replace(/\/+$/, '') };
  }
}
