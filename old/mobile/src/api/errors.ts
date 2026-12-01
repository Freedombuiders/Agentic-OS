/**
 * What can go wrong calling the cloud, as a closed set the screens can switch on.
 * The cloud's own messages are Vietnamese only, so the UI shows its own text per
 * kind (see errorMessageKey) and keeps the server's message for debugging.
 * A CloudError never carries a token, a header or a request body.
 */
import { isMachineError, type MachineError } from './machine';
export type CloudErrorKind =
  /** 401 on a call made with a session token: expired, revoked, or the user was disabled. */
  | 'unauthorized'
  /** 401 on a sign-in call: the cloud did not accept the credential (bad or expired ID token). */
  | 'credentials'
  /** 403 on a sign-in call: the account is disabled. */
  | 'disabled'
  /** 403 on any other call. */
  | 'forbidden'
  | 'not_found'
  | 'rate_limited'
  | 'bad_request'
  /** The request never got an answer: no connection, DNS, refused. */
  | 'network'
  /** No answer within the time limit. */
  | 'timeout'
  | 'server'
  /** A 2xx whose body is not what the types promise. */
  | 'invalid_response'
  /** The app has no cloud address. */
  | 'not_configured';

export class CloudError extends Error {
  constructor(
    readonly kind: CloudErrorKind,
    readonly status?: number,
    /** The cloud's machine-readable error code, e.g. "forbidden". */
    readonly code?: string,
    /** The cloud's message (Vietnamese). For logs and tests, not for the UI. */
    readonly serverMessage?: string,
  ) {
    super(`cloud error: ${kind}${status ? ` (${status})` : ''}`);
    this.name = 'CloudError';
  }

  /** Trying again later can help. */
  get retryable(): boolean {
    return this.kind === 'network' || this.kind === 'timeout' || this.kind === 'server' || this.kind === 'rate_limited';
  }
}

export const isCloudError = (e: unknown): e is CloudError => e instanceof CloudError;

export type MachineMessageKey =
  | 'machineErrors.offline' | 'machineErrors.unauthorized' | 'machineErrors.forbidden' | 'machineErrors.invalidTicket'
  | 'machineErrors.notEnabled' | 'machineErrors.tooMany' | 'machineErrors.rateLimited' | 'machineErrors.generic'
  | 'machineErrors.machineOffline' | 'machineErrors.pairingNotConfigured' | 'machineErrors.stale' | 'machineErrors.conflict'
  | 'machineErrors.sendBlocked' | 'machineErrors.careOff' | 'machineErrors.notFound';

/** Messages for calls to the computer at home (MachineError, see machine.ts). */
function machineMessageKey(error: MachineError): MachineMessageKey {
  switch (error.kind) {
    case 'offline': return 'machineErrors.offline';
    case 'unauthorized': case 'not_paired': return 'machineErrors.unauthorized';
    case 'forbidden': return 'machineErrors.forbidden';
    case 'invalid_ticket': return 'machineErrors.invalidTicket';
    case 'not_enabled': return 'machineErrors.notEnabled';
    case 'too_many_devices': return 'machineErrors.tooMany';
    case 'rate_limited': return 'machineErrors.rateLimited';
    case 'conflict':
      if (error.code === 'stale_revision') return 'machineErrors.stale';
      if (error.code === 'send_blocked') return 'machineErrors.sendBlocked';
      return 'machineErrors.conflict';
    case 'not_found': return 'machineErrors.notFound';
    case 'server': return error.code === 'care_unavailable' ? 'machineErrors.careOff' : 'machineErrors.generic';
    default: return 'machineErrors.generic';
  }
}

export function errorMessageKey(error: unknown):
  | 'errors.network' | 'errors.timeout' | 'errors.server' | 'errors.rateLimited' | 'errors.notFound'
  | 'errors.forbidden' | 'errors.invalidResponse' | 'errors.notConfigured' | 'errors.generic' | MachineMessageKey {
  if (isMachineError(error)) return machineMessageKey(error);
  if (!isCloudError(error)) return 'errors.generic';
  // pairing answers from the cloud (POST /machines/:id/pair-ticket)
  if (error.code === 'machine_offline') return 'machineErrors.machineOffline';
  if (error.status === 503 && error.code === 'not_configured') return 'machineErrors.pairingNotConfigured';
  switch (error.kind) {
    case 'network': return 'errors.network';
    case 'timeout': return 'errors.timeout';
    case 'server': return 'errors.server';
    case 'rate_limited': return 'errors.rateLimited';
    case 'not_found': return 'errors.notFound';
    case 'forbidden': return 'errors.forbidden';
    case 'invalid_response': return 'errors.invalidResponse';
    case 'not_configured': return 'errors.notConfigured';
    default: return 'errors.generic';
  }
}
