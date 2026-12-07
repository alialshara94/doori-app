import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service.js';

@Global()
// A factory: the constructor takes plain config (for tests), which Nest cannot inject by type.
@Module({
  providers: [{ provide: MailService, useFactory: () => new MailService() }],
  exports: [MailService],
})
export class MailModule {}
