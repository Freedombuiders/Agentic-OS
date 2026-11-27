/** D1 rows for machines (T23). */
import type { ApiMachine } from '../../../packages/api-types/src/index';

export interface MachineRow {
  id: string;
  user_id: string;
  label: string;
  public_key: string;
  tunnel_url: string | null;
  tunnel_ts: number | null;
  last_seen_at: number | null;
  created_at: number;
}

/** A machine that has not reported in for this long is shown offline. It reports every 10 minutes while the gateway runs. */
export const MACHINE_ONLINE_WINDOW_MS = 25 * 60_000;
/** How far a tunnel report's `ts` may be from the cloud's clock. */
export const TUNNEL_TS_SKEW_MS = 5 * 60_000;
export const MAX_MACHINES_PER_USER = 20;

export function machineJson(m: MachineRow, now: number): ApiMachine {
  return {
    id: m.id,
    label: m.label,
    tunnelUrl: m.tunnel_url,
    online: !!m.tunnel_url && m.last_seen_at !== null && now - m.last_seen_at < MACHINE_ONLINE_WINDOW_MS,
    lastSeenAt: m.last_seen_at === null ? null : new Date(m.last_seen_at).toISOString(),
    createdAt: new Date(m.created_at).toISOString(),
  };
}
