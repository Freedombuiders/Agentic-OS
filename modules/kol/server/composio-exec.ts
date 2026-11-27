/**
 * The one exit from KOL Studio to the social platforms (Instagram, TikTok,
 * YouTube; Facebook goes through Content Studio). Every tool call goes through
 * executeTool(), which reuses Content Studio's Composio client (same key, same
 * upload allowlist FB_MEDIA_DIR) and maps failures to typed errors.
 *
 * Never log tool arguments or results: they carry captions, tokens and
 * account data. Only the slug, the duration and ok/failed are logged.
 *
 * Tests replace the executor with _setToolExecutor(); nothing in a unit test
 * may reach Composio.
 */

import {
  ComposioAuthError,
  ComposioConnectionExpiredError,
  ComposioRateLimitError,
  getComposio,
  hasComposioKey,
  listConnections,
  type ComposioConnection,
} from '../../_lib/composio.js';
import { asArr, asNum, asObj, asStr, classifyExecError, findRecord, findString } from '../../_lib/social-stats/index.js';
import { logger } from './compat.js';

export { ComposioAuthError, ComposioConnectionExpiredError, ComposioRateLimitError, hasComposioKey };
export type { ComposioConnection };

export interface ExecTarget {
  /** Composio connected account id (kol_accounts.connection_id). */
  connectionId: string;
  /** Composio user_id owning that connection (kol_accounts.entity_id). */
  entityId: string;
}

export type ToolExecutor = (slug: string, args: Record<string, unknown>, target: ExecTarget) => Promise<unknown>;
export type ConnectionLister = (toolkit: string) => Promise<ComposioConnection[]>;

/**
 * Thrown by a platform adapter when a call that may already have made the
 * post public failed in a way that leaves the outcome unknown. The publisher
 * fails the target with UNCERTAIN_MESSAGE and never retries it.
 */
export class UncertainOutcomeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UncertainOutcomeError';
  }
}

/** Maps any failure to ComposioAuthError / ComposioConnectionExpiredError / ComposioRateLimitError or a plain Error (shared with the social module). */
export { classifyExecError };

const defaultExecutor: ToolExecutor = async (slug, args, target) => {
  const start = Date.now();
  let ok = false;
  try {
    const result = await getComposio().tools.execute(slug, {
      userId: target.entityId,
      connectedAccountId: target.connectionId,
      arguments: args,
      dangerouslySkipVersionCheck: true,
    });
    if (!result.successful) throw new Error(result.error ?? `${slug} failed`);
    ok = true;
    return result.data;
  } catch (err) {
    throw classifyExecError(err);
  } finally {
    logger.info({ slug, ok, durationMs: Date.now() - start }, 'kol composio call');
  }
};

let executor: ToolExecutor = defaultExecutor;
let lister: ConnectionLister = (toolkit) => listConnections(toolkit);

/**
 * Runs one Composio tool and returns its `data`. Throws a typed error on
 * failure. file_uploadable params take local paths under FB_MEDIA_DIR.
 */
export async function executeTool<T = unknown>(slug: string, args: Record<string, unknown>, target: ExecTarget): Promise<T> {
  try {
    return (await executor(slug, args, target)) as T;
  } catch (err) {
    throw classifyExecError(err);
  }
}

/** Composio connected accounts of one toolkit (any status). */
export function listToolkitConnections(toolkit: string): Promise<ComposioConnection[]> {
  return lister(toolkit);
}

/** Test hook: replace (or restore with null) the tool executor. */
export function _setToolExecutor(fn: ToolExecutor | null): void {
  executor = fn ?? defaultExecutor;
}

/** Test hook: replace (or restore with null) the connection lister. */
export function _setConnectionLister(fn: ConnectionLister | null): void {
  lister = fn ?? ((toolkit) => listConnections(toolkit));
}

// ── Response helpers ─────────────────────────────────────────────────
// Composio wraps tool results inconsistently; the tolerant readers live in the shared social-stats library.
export { asArr, asNum, asObj, asStr, findRecord, findString };
