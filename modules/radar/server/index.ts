import { defineModule, type ModuleContext } from '../../../src/modules/sdk.js';
import { reconcileApifySpend } from '../../_lib/collect/apify-spend.js';
import { apifyIntegration } from './apify-integration.js';
import { getApifyTokens } from './collectors/apify.js';
import { rsshubIntegration } from './rsshub-integration.js';
import { setAmbientContext, withContext } from './context.js';
import { registerRadarRoutes } from './routes.js';
import { failStaleRuns } from './store.js';
import { latestSummary, summaryForAgent } from './summary.js';
import { startRadarWorker } from './worker.js';

export function createRadarModule() {
  const stops = new WeakMap<ModuleContext, () => void>();
  return defineModule({
    integrations: [apifyIntegration, rsshubIntegration],
    routes(app, ctx) {
      app.use('*', (_c, next) => withContext(ctx, next));
      app.use('*', async (c, next) => {
        await next();
        if (c.req.method !== 'GET' && c.res.ok) ctx.events.emit('changed', { path: c.req.path });
      });
      app.get('/latest', (c) => c.json({ latest: latestSummary() }));
      registerRadarRoutes(app);
    },
    start(ctx) {
      setAmbientContext(ctx);
      withContext(ctx, () => {
        try {
          const stale = failStaleRuns();
          if (stale) ctx.log.warn({ stale }, 'radar: marked interrupted runs as failed');
        } catch (err) {
          ctx.log.warn({ err }, 'radar: could not clean stale runs');
        }
      });
      // Apify runs an earlier process left open: look them up, stop the ones still going, settle their cost
      void reconcileApifySpend(ctx.db, { tokens: getApifyTokens(), module: 'radar' })
        .then((r) => { if (r.settled || r.open) ctx.log.info(r, 'radar: đối soát lượt chạy Apify dở'); })
        .catch((err) => ctx.log.warn({ err }, 'radar: could not reconcile Apify spend'));
      stops.get(ctx)?.();
      stops.set(ctx, startRadarWorker(ctx, (text) => {
        ctx.attention.raise({ key: 'radar:report', title: 'Radar có báo cáo mới', detail: text, link: '/m/radar', severity: 'info' });
        ctx.events.emit('report', {});
      }));
    },
    stop(ctx) {
      stops.get(ctx)?.();
      stops.delete(ctx);
      setAmbientContext(undefined);
    },
    agentContext(_input, ctx) {
      return withContext(ctx, summaryForAgent);
    },
    provides(ctx) {
      return { latest: () => withContext(ctx, latestSummary) };
    },
  });
}
export default createRadarModule();
