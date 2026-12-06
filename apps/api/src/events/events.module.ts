import { Module } from '@nestjs/common';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';
import { StatsController } from './stats.controller.js';

@Module({
  controllers: [EventsController, StatsController],
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}
