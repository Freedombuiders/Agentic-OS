/** Builds the Hono app. The platform `Env` arrives as Hono bindings (see src/index.ts and tests). */
import { Hono } from 'hono';
import type { AppEnv } from './app-types';
import { requireAdmin, requireSession } from './http/auth';
import { notFoundHandler, onError } from './http/errors';
import { adminPackRoutes } from './routes/admin-packs';
import { adminUserRoutes } from './routes/admin-users';
import { authRoutes } from './routes/auth';
import { devBlobRoutes } from './routes/dev-blobs';
import { pairJwks } from './keys/pair-tickets';
import { machineRoutes } from './routes/machines';
import { meRoutes } from './routes/me';
import { packRoutes } from './routes/packs';
import { uploadRoutes } from './routes/uploads';

export function createApp() {
  const app = new Hono<AppEnv>();
  app.onError(onError);
  app.notFound(notFoundHandler);
  app.get('/health', (c) => c.json({ ok: true }));
  app.route('/auth', authRoutes);
  app.route('/me', meRoutes);
  app.route('/packs', packRoutes);
  app.route('/uploads', uploadRoutes);
  app.route('/machines', machineRoutes);
  // Public keys that sign pair tickets; machines fetch them to check a ticket (T23).
  app.get('/.well-known/jwks.json', (c) => {
    c.header('Cache-Control', 'public, max-age=300');
    return c.json(pairJwks(c.env));
  });

  const admin = new Hono<AppEnv>();
  admin.use('*', requireSession, requireAdmin);
  admin.route('/', adminUserRoutes);
  admin.route('/', adminPackRoutes);
  app.route('/admin', admin);

  app.route('/_dev/blobs', devBlobRoutes);
  return app;
}
