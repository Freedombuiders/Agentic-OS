import { defineModule } from '../../../src/modules/sdk.js';
import type { ModuleContext } from '../../../src/modules/sdk.js';
import { registerCareRoutes, type CareApiDeps } from './api/index.js';
import { createCareOwnerApi, type CareOwnerApi } from './api/owner-api.js';
import { createCareSchema } from './persistence/schema.js';
import { createCustomersApi, type CareCustomersApi } from './customers-service.js';
import { draftStats, type DraftStatsRange } from './draft-stats.js';
import { careState, startCare, stopCare } from './module-runtime.js';
import { parseHandoffKeywords, parseHandoffPauseMinutes } from './policy/handoff.js';

/** The deps the care routes run with; the dashboard mount and the phone's owner API share them. */
function careApiDeps(ctx: ModuleContext): CareApiDeps {
  const state = careState(ctx);
  const { runtime, stores } = state;
  return {
    stores,
    db: ctx.db,
    outboxService: runtime.service,
    reconcileIntent: async (intentId) => (await runtime.dispatcher.reconcile(intentId)).intent,
    backlogSources: [runtime.backlogSource],
    media: state.media,
    outboundMedia: state.outboundMedia,
    connectors: state.registry,
    botSettings: () => {
      const all = ctx.settings.all();
      const num = (v: unknown, d: number): number => (Number.isFinite(Number(v)) ? Number(v) : d);
      return {
        aiEnabled: ctx.settings.get<boolean>('aiEnabled', true),
        autoSendEnabled: ctx.settings.get<boolean>('autoSendEnabled', false),
        handoffKeywords: parseHandoffKeywords(all.handoffKeywords),
        handoffPauseMinutes: parseHandoffPauseMinutes(all.handoffPauseMinutes),
        turnDebounceSeconds: num(ctx.settings.get<number>('turnDebounceSeconds', 0), 0),
        quietHoursStart: ctx.settings.get<string>('quietHoursStart', '22:00'),
        quietHoursEnd: ctx.settings.get<string>('quietHoursEnd', '07:00'),
      };
    },
    onError: (err) => ctx.log.error({ err }, 'care api error'),
  };
}

export default defineModule({
  routes(app, ctx) {
    registerCareRoutes(app, careApiDeps(ctx));
  },

  migrate(ctx) {
    // additive and idempotent: also lays the tables that are created in code (outbox, workflow, audit...)
    createCareSchema(ctx.db);
  },

  start: (ctx) => startCare(ctx),
  stop: (ctx) => stopCare(ctx),

  provides: (ctx) => {
    let customers: CareCustomersApi | undefined;
    let ownerApi: CareOwnerApi | undefined;
    return {
      get careChannels() {
        return careState(ctx).channels;
      },
      /** read-only, decrypted customer data + the durable change feed (customers-service.ts); modules only, no HTTP */
      get customers(): CareCustomersApi {
        customers ??= createCustomersApi(ctx.db, () => careState(ctx).stores);
        return customers;
      },
      /** read-only counts of bot drafts (sent unchanged, edited, discarded) by creation time; draft-stats.ts */
      draftStats: (range: DraftStatsRange) => draftStats(ctx.db, range),
      /**
       * T25: the owner actions of the inbox for the paired phone (src/mobile). Runs care's own route handlers in process
       * with the caller as actor; only the routes in OWNER_API_ROUTES are reachable. See api/owner-api.ts.
       */
      get ownerApi(): CareOwnerApi {
        ownerApi ??= createCareOwnerApi(() => careApiDeps(ctx));
        return ownerApi;
      },
    };
  },
});
