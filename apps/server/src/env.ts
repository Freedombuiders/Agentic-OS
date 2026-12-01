import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repo root (apps/server/src or apps/server/dist -> up three). */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export function loadEnv(): void {
  try {
    process.loadEnvFile(path.join(ROOT, '.env'));
  } catch {
    /* no .env: defaults apply */
  }
}
