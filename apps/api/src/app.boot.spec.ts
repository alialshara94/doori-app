import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { Test } from '@nestjs/testing';

/**
 * Wiring test: unit tests build services by hand, so a dependency Nest cannot resolve
 * only shows up when the app starts. Compiles with tsc (decorator metadata) and boots the DI graph.
 */
describe('AppModule wiring', () => {
  afterAll(() => rmSync('.boot-test', { recursive: true, force: true }));

  it('resolves every provider', async () => {
    // Own output folder: never touch dist/, a running `pnpm dev` is using it.
    execSync('npx tsc -p tsconfig.build.json --outDir .boot-test --incremental false', { stdio: 'pipe' });
    const { AppModule } = await import('../.boot-test/app.module.js' as string);
    const { PrismaService } = await import('../.boot-test/prisma/prisma.service.js' as string);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
    expect(moduleRef).toBeDefined();
  }, 60_000);
});
