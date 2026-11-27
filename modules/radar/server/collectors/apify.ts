/**
 * Radar's side of Apify. The client, the token rotation and the spend ledger live in modules/_lib/collect (shared
 * with Dream 100); this file adds where Radar finds its tokens and keeps the old import paths working.
 */

import { apifyKeyStore } from '../../../_lib/collect/spend.js';
import {
  runActorRotating as runRotating,
  type RotatingOptions,
  type RotationStore,
  type RunResult,
} from '../../../_lib/collect/apify.js';
import { radarDatabase } from '../context.js';
import { loadIntegrationValues } from '../integration-values.js';
import type { CollectDeps } from './index.js';

export {
  abortRun,
  ApifyError,
  getRun,
  isTokenRefusal,
  memoryRotationStore,
  restMsFor,
  restToken,
  rotationOrder,
  runActor,
  tokenFingerprint,
  type RotationStore,
  type RunOptions,
  type RunResult,
} from '../../../_lib/collect/apify.js';

/** Integration fields holding the tokens, in rotation order. */
export const APIFY_TOKEN_FIELDS = ['api_token', 'api_token_2', 'api_token_3'] as const;

const uniq = (list: (string | null | undefined)[]): string[] => [...new Set(list.map((t) => (t ?? '').trim()).filter(Boolean))];

/** Every stored token, in rotation order, without blanks or duplicates. */
export function getApifyTokens(deps?: CollectDeps): string[] {
  if (deps && 'apifyTokens' in deps) return uniq(deps.apifyTokens ?? []);
  if (deps && 'apifyToken' in deps) return uniq([deps.apifyToken]);
  try {
    const values = loadIntegrationValues('apify');
    return uniq(APIFY_TOKEN_FIELDS.map((k) => values?.[k]));
  } catch {
    return [];
  }
}

export function getApifyToken(deps?: CollectDeps): string | null {
  return getApifyTokens(deps)[0] ?? null;
}

/** The app's rotation store: the apify_kv table shared with Dream 100, so a resting key rests for both. */
export const dbRotationStore: RotationStore = {
  get: (k) => apifyKeyStore(radarDatabase()).get(k),
  set: (k, v) => apifyKeyStore(radarDatabase()).set(k, v),
};

/** runActorRotating with Radar's default store. */
export function runActorRotating(
  actorId: string,
  input: Record<string, unknown>,
  o: Omit<RotatingOptions, 'store'> & { store?: RotationStore },
): Promise<RunResult & { keyIndex: number }> {
  return runRotating(actorId, input, { ...o, store: o.store ?? dbRotationStore });
}
