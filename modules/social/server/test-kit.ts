// Test helpers: an in-memory database with the module's migrations, marketing's real metric functions, and a
// scripted Composio (executor + connection lister). Not imported by production code.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ComposioConnection } from '../../_lib/composio.js';
import { openDb } from '../../../src/core/db.js';
import { createLogger } from '../../../src/core/log.js';
import { erOf, median } from '../../marketing/server/analytics/metrics.js';
import { dueMilestone } from '../../marketing/server/analytics/schedule.js';
import { _setSocialExecutor, _setSocialLister } from './source.js';
import { createSocial, type MetricKit, type Social } from './service.js';

const MIGRATIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

export const kit: MetricKit = { erOf, median, dueMilestone };

export type Script = Record<string, (args: Record<string, unknown>, target: { connectionId: string }) => unknown>;

export interface SocialKit {
  social: Social;
  db: ReturnType<typeof openDb>;
  clock: { t: number };
  calls: { slug: string; args: Record<string, unknown>; connectionId: string }[];
  attention: { raised: { key: string; title: string }[]; resolved: string[] };
  hasKey: { v: boolean };
  script(map: Script): void;
  connections(list: ComposioConnection[]): void;
  cleanup(): void;
}

export const conn = (id: string, toolkit: string, status = 'ACTIVE'): ComposioConnection => ({ id, toolkit, status, alias: null, entityId: `u-${id}`, authConfigId: 'ac' });

export function makeSocialKit(t0: number): SocialKit {
  const db = openDb(':memory:');
  for (const f of fs.readdirSync(MIGRATIONS).filter((x) => x.endsWith('.sql')).sort()) db.exec(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8'));
  const clock = { t: t0 };
  const calls: SocialKit['calls'] = [];
  const attention: SocialKit['attention'] = { raised: [], resolved: [] };
  const hasKey = { v: true };
  let map: Script = {};
  _setSocialExecutor(async (slug, args, target) => {
    calls.push({ slug, args, connectionId: target.connectionId });
    const fn = map[slug];
    if (!fn) throw new Error(`unexpected tool ${slug}`);
    return fn(args, target);
  });
  let conns: ComposioConnection[] = [];
  _setSocialLister(async (toolkit) => conns.filter((c) => c.toolkit === toolkit));
  const social = createSocial({
    db,
    log: createLogger({ level: 'silent' }),
    kit: () => kit,
    hasKey: () => hasKey.v,
    now: () => clock.t,
    attention: {
      raise: (i) => void attention.raised.push({ key: i.key, title: i.title }),
      resolve: (k) => void attention.resolved.push(k),
    },
  });
  return {
    social, db, clock, calls, attention, hasKey,
    script: (m) => { map = m; },
    connections: (l) => { conns = l; },
    cleanup: () => {
      _setSocialExecutor(null);
      _setSocialLister(null);
      db.close();
    },
  };
}
