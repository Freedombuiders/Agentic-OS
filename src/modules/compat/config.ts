import path from 'node:path';
import { defaultRootDir } from '../../core/config.js';
import { onBind } from './state.js';
import { DEFAULT_AGENT_ID } from '../../agents/default-agent.js';

// Live bindings: re-assigned by bindCompat, so importers always see current values.
export let PROJECT_ROOT: string = defaultRootDir();
export let STORE_DIR: string = path.join(PROJECT_ROOT, 'data', 'store');
export let ZALO_CONTROL_PORT = 4381;
// the default team's Trợ lý bot (was the old sample agent 'main'); ported code uses it as its own agent id
export let AGENT_ID = DEFAULT_AGENT_ID;
export let AIOS_CONFIG: Record<string, unknown> = {};
/**
 * @deprecated Old name kept for ported code and third-party modules; use AIOS_CONFIG. Same object, updated together.
 * Remove after one release that ships AIOS_CONFIG (see docs/dev/NGUON-GOC-CODE.md, "Tên kỹ thuật cũ").
 */
export let CLAUDECLAW_CONFIG: Record<string, unknown> = AIOS_CONFIG;
export let DB_ENCRYPTION_KEY = '';

onBind((deps) => {
  PROJECT_ROOT = deps.config.rootDir;
  STORE_DIR = path.join(deps.config.dataDir, 'store');
  ZALO_CONTROL_PORT = Number(process.env.ZALO_CONTROL_PORT) || deps.config.port + 1;
  AIOS_CONFIG = { timezone: deps.config.timezone, host: deps.config.host, port: deps.config.port };
  CLAUDECLAW_CONFIG = AIOS_CONFIG;
  DB_ENCRYPTION_KEY = deps.config.encryptionKey ?? '';
});
