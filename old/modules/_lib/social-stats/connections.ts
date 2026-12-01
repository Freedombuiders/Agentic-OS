// Account linking: which Composio connection an account acts through. The caller supplies the lister (so tests
// never reach Composio) and checks the key first.
import type { ComposioConnection } from '../composio.js';
import { SocialStatsError } from './errors.js';
import type { ExecTarget } from './types.js';

export type ConnectionLister = (toolkit: string) => Promise<ComposioConnection[]>;

/**
 * The ACTIVE connection `connectionId` of `toolkit` as an exec target. 502 when the list cannot be read, 404 when
 * it is not there, 409 when it is not ACTIVE (expired, revoked): the owner reconnects in Composio.
 */
export async function requireActiveConnection(list: ConnectionLister, toolkit: string, connectionId: string, label: string): Promise<ExecTarget> {
  let conns: ComposioConnection[];
  try {
    conns = await list(toolkit);
  } catch (err) {
    throw new SocialStatsError(502, `Không đọc được danh sách kết nối Composio: ${String((err as Error)?.message ?? err).slice(0, 160)}`);
  }
  const conn = conns.find((c) => c.id === connectionId);
  if (!conn) throw new SocialStatsError(404, `Không tìm thấy kết nối ${label} này trong Composio.`);
  if (conn.status !== 'ACTIVE') {
    throw new SocialStatsError(409, `Kết nối ${label} đang ở trạng thái ${conn.status}. Hãy kết nối lại trong Composio rồi thử lại.`);
  }
  return { connectionId: conn.id, entityId: conn.entityId };
}
