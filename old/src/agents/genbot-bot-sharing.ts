// One GenBot bot per company (docs/dev/tasks/SUA-SAU-PHAN-BIEN.md §5).
//
// A GenBot bot answers from its own standing instructions and saved memory, which live in GenBot, outside AIOS's
// brain permissions. Two agents that point at the same bot_id but are granted different brain folders (different
// companies) would therefore mix data through the bot's memory. The agent registry refuses to save or load such an
// agent, and a team install is refused before anything is written.
import type { AgentConfig } from '../core/types.js';

/** Just what the check reads, so a team install can test an agent before it exists. */
export type BotSharingAgent = Pick<AgentConfig, 'id' | 'name' | 'runtime' | 'runtimeOptions'> & { access: Pick<AgentConfig['access'], 'brain'> };

/** The GenBot bot an agent talks to, or null (not a GenBot agent, or no bot_id yet). */
export function genbotBotId(a: BotSharingAgent): string | null {
  if (a.runtime !== 'genbot') return null;
  const v = a.runtimeOptions.bot_id;
  const id = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
  return id || null;
}

/** Brain folders the agent can actually read or write (an entry with no globs grants nothing), sorted. */
export function grantedBrainFolders(a: BotSharingAgent): string[] {
  return Object.entries(a.access.brain)
    .filter(([, g]) => g.read.length > 0 || g.write.length > 0)
    .map(([folder]) => folder)
    .sort();
}

const sameSet = (x: string[], y: string[]) => x.length === y.length && x.every((v, i) => v === y[i]);
const describe = (folders: string[]) => (folders.length ? folders.map((f) => `"${f}"`).join(', ') : 'không thư mục nào');

export class GenbotBotSharedError extends Error {
  /** api/errors.ts maps this code to HTTP 409. */
  readonly code = 'conflict';
  constructor(
    message: string,
    readonly botId: string,
    readonly otherAgentId: string,
  ) {
    super(message);
    this.name = 'GenbotBotSharedError';
  }
}

/**
 * The first agent in `others` that uses the same GenBot bot as `agent` with a different set of brain folders, as a
 * Vietnamese refusal; null when there is none. `others` may contain `agent` itself (same id is skipped).
 */
export function findBotSharingConflict(agent: BotSharingAgent, others: Iterable<BotSharingAgent>): GenbotBotSharedError | null {
  const botId = genbotBotId(agent);
  if (!botId) return null;
  const mine = grantedBrainFolders(agent);
  for (const o of others) {
    if (o.id === agent.id || genbotBotId(o) !== botId) continue;
    const theirs = grantedBrainFolders(o);
    if (sameSet(mine, theirs)) continue;
    return new GenbotBotSharedError(
      `Bot GenBot "${botId}" đã được agent "${o.name}" (${o.id}) dùng với thư mục brain ${describe(theirs)}, ` +
        `còn agent "${agent.name}" (${agent.id}) lại được cấp ${describe(mine)}. ` +
        'Bộ nhớ và chỉ dẫn của bot GenBot nằm ngoài quyền brain của AIOS, nên dùng chung một bot cho hai công ty sẽ trộn dữ liệu. ' +
        'Hãy tạo một bot riêng trong GenBot cho công ty này và điền mã bot đó, hoặc cấp cho hai agent đúng cùng thư mục brain.',
      botId,
      o.id,
    );
  }
  return null;
}
