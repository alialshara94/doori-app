import './load-env.js';
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { RedisIoAdapter } from './redis-io.adapter.js';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:5173';

  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors({ origin: webOrigin, credentials: true });
  app.enableShutdownHooks();

  const ioAdapter = new RedisIoAdapter(app, webOrigin);
  const redisUrl = process.env.REDIS_URL;
  if (redisUrl) {
    await ioAdapter.connectToRedis(redisUrl);
  } else {
    logger.warn('REDIS_URL not set: Socket.IO runs in-memory (single process only)');
  }
  app.useWebSocketAdapter(ioAdapter);

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  logger.log(`API listening on http://localhost:${port}/api`);
}

void bootstrap();
