import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Production: one service serves the built web app next to the API, so cookies and
 * websockets stay on one origin. In development WEB_DIST is unset and Vite does this.
 */
export function serveWeb(app: NestExpressApplication, dir: string): boolean {
  const index = join(dir, 'index.html');
  if (!existsSync(index)) return false;

  app.useStaticAssets(dir, {
    setHeaders: (res: Response, path: string) => {
      // Vite puts a content hash in /assets names; everything else must be re-checked.
      const hashed = /[\\/]assets[\\/]/.test(path);
      res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });

  // Page addresses such as /o/:token and /v/:slug/staff are routed by the web app itself.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const page = (req.method === 'GET' || req.method === 'HEAD') && !/^\/(api|socket\.io|assets)(\/|$)/.test(req.path);
    if (!page) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(index);
  });
  return true;
}
