import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serveWeb } from './web-static.js';

@Controller('health')
class Health {
  @Get()
  ok() {
    return { ok: true };
  }
}
@Module({ controllers: [Health] })
class TestModule {}

describe('serving the built web app', () => {
  let app: NestExpressApplication;
  let base: string;
  const dir = mkdtempSync(join(tmpdir(), 'doori-web-'));

  beforeAll(async () => {
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<title>app</title>');
    writeFileSync(join(dir, 'assets', 'app-abc123.js'), 'x');
    app = await NestFactory.create<NestExpressApplication>(TestModule, { logger: false });
    app.setGlobalPrefix('api');
    expect(serveWeb(app, dir)).toBe(true);
    await app.listen(0);
    base = (await app.getUrl()).replace('[::1]', 'localhost');
  });
  afterAll(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('answers page addresses with the web app', async () => {
    for (const path of ['/', '/o/AbCdEf123456', '/v/cafe/staff']) {
      const res = await fetch(base + path);
      expect(await res.text()).toContain('<title>app</title>');
      expect(res.headers.get('cache-control')).toBe('no-cache');
    }
  });

  it('leaves the API alone and does not disguise a missing file as a page', async () => {
    expect(await (await fetch(`${base}/api/health`)).json()).toEqual({ ok: true });
    expect((await fetch(`${base}/api/nothing`)).status).toBe(404);
    expect((await fetch(`${base}/assets/old-chunk.js`)).status).toBe(404);
  });

  it('caches hashed assets for long', async () => {
    const res = await fetch(`${base}/assets/app-abc123.js`);
    expect(res.headers.get('cache-control')).toContain('immutable');
  });

  it('does nothing when there is no build', () => {
    expect(serveWeb(app, join(dir, 'missing'))).toBe(false);
  });
});
