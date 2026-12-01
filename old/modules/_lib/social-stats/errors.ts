// Typed failures of the social platforms (Instagram, YouTube, TikTok) through Composio.
import {
  ComposioAuthError,
  ComposioConnectionExpiredError,
  ComposioRateLimitError,
  FbBudgetExceeded,
  classifyComposioError,
} from '../composio.js';

export { ComposioAuthError, ComposioConnectionExpiredError, ComposioRateLimitError, FbBudgetExceeded };

/**
 * A failure the owner must act on, with an HTTP-like status: 404 not found, 409 wrong state (personal Instagram
 * account, connection not ACTIVE, channel not owned), 502 the platform answered nothing usable. The message is
 * Vietnamese and safe to show.
 */
export class SocialStatsError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'SocialStatsError';
  }
}

/** Error texts that mean the connection's token is no longer usable (Composio's classifier misses some). */
const EXPIRED_HINTS = /access_token_invalid|invalid_grant|token (?:has been )?(?:revoked|invalidated)|NoActiveConnection|connected account (?:is )?(?:not active|inactive|disabled)|"code"\s*:\s*190\b/i;

/**
 * Content Studio's classifier treats any "expired" as an expired connection; platforms also say "expired" about
 * media (an Instagram container, a TikTok upload URL). Only messages about the login itself mean EXPIRED.
 */
const AUTH_WORDS = /token|oauth|session|auth|credential|reauthori|connect|log ?in|"code"\s*:\s*190\b/i;

/** Maps any failure to ComposioAuthError / ComposioConnectionExpiredError / ComposioRateLimitError or a plain Error. */
export function classifyExecError(err: unknown): Error {
  if (err instanceof SocialStatsError || err instanceof FbBudgetExceeded) return err;
  const typed = classifyComposioError(err);
  if (typed instanceof ComposioConnectionExpiredError && !AUTH_WORDS.test(typed.message)) return new Error(typed.message);
  if (typed instanceof ComposioAuthError || typed instanceof ComposioConnectionExpiredError || typed instanceof ComposioRateLimitError) return typed;
  const message = typed.message;
  if (EXPIRED_HINTS.test(message)) return new ComposioConnectionExpiredError(message);
  return typed;
}

/** Permission errors (missing scope, insights not allowed for this account or media). */
export function isPermissionError(err: unknown): boolean {
  const m = err instanceof Error ? err.message : String(err);
  return /permission|not authori[sz]ed|insufficient|scope|forbidden|\(#10\)|\(#200\)|"code"\s*:\s*(10|200|403)\b/i.test(m);
}
