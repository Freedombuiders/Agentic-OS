// Ghép bot + chế độ AI. Chat 1-1: hội thoại > nick > bot CSKH mặc định.
// Nhóm: giao theo từng nhóm (hội thoại) > bot nhóm của nick (nếu có) > KHÔNG bot: nhóm chưa giao thì bot không soạn.
import type { CareAiMode, CareAssignment, CareAssignSource, CareEffective } from '@aios/shared';
import type { ServerContext } from '../context.js';

export const DEFAULT_GROUP_DAILY_CAP = 20;

interface AssignRow { dm_bot_id: string | null; dm_mode: CareAiMode; group_bot_id: string | null; group_mode: CareAiMode; group_daily_cap: number }

export function getAssignment(ctx: ServerContext, accountId: string): CareAssignment {
  const r = ctx.db.prepare('SELECT * FROM care_account_assignments WHERE account_id=?').get(accountId) as AssignRow | undefined;
  return {
    dm: { botId: r?.dm_bot_id ?? null, mode: r?.dm_mode ?? 'draft' },
    group: { botId: r?.group_bot_id ?? null, mode: r?.group_mode ?? 'observe', dailyCap: r?.group_daily_cap ?? DEFAULT_GROUP_DAILY_CAP },
  };
}

export function setAssignment(ctx: ServerContext, accountId: string, a: CareAssignment): void {
  ctx.db
    .prepare(
      `INSERT INTO care_account_assignments (account_id, dm_bot_id, dm_mode, group_bot_id, group_mode, group_daily_cap) VALUES (?,?,?,?,?,?)
       ON CONFLICT(account_id) DO UPDATE SET dm_bot_id=excluded.dm_bot_id, dm_mode=excluded.dm_mode, group_bot_id=excluded.group_bot_id, group_mode=excluded.group_mode, group_daily_cap=excluded.group_daily_cap`,
    )
    .run(accountId, a.dm.botId, a.dm.mode, a.group.botId, a.group.mode, a.group.dailyCap);
}

export const botExists = (ctx: ServerContext, id: string): boolean => !!ctx.db.prepare('SELECT 1 FROM bots WHERE id=?').get(id);

/** Tên bot CSKH đầu tiên dùng được (cùng cách chọn với runBotForRole), hoặc null. */
function defaultBotName(ctx: ServerContext): string | null {
  const r = ctx.db.prepare("SELECT name FROM bots WHERE role='cskh' AND paused=0 AND key_cipher IS NOT NULL ORDER BY created_at, rowid LIMIT 1").get() as { name: string } | undefined;
  return r?.name ?? null;
}

export interface Resolved extends CareEffective {
  /** Bot được ghép (hội thoại hoặc nick) nhưng đã bị xoá: đã quay về mặc định. */
  droppedBotId: string | null;
}

export function resolveEffective(
  ctx: ServerContext,
  conv: { bot_id: string | null; ai_mode_override: string | null },
  accountId: string,
  kind: string,
): Resolved {
  const a = getAssignment(ctx, accountId);
  const nick = kind === 'group' ? a.group : a.dm;
  const nickSrc: CareAssignSource = kind === 'group' ? 'nick-group' : 'nick-dm';

  let botId: string | null = null;
  let botSource: CareAssignSource = 'default';
  if (conv.bot_id) { botId = conv.bot_id; botSource = 'conversation'; }
  else if (nick.botId) { botId = nick.botId; botSource = nickSrc; }

  let droppedBotId: string | null = null;
  let botName: string | null = null;
  if (botId) {
    const row = ctx.db.prepare('SELECT name FROM bots WHERE id=?').get(botId) as { name: string } | undefined;
    if (row) botName = row.name;
    else { droppedBotId = botId; botId = null; botSource = 'default'; }
  }
  // Nhóm chưa giao bot: không rơi về bot mặc định (mỗi bot chỉ ôm các nhóm được giao).
  if (!botId && kind !== 'group') botName = defaultBotName(ctx);

  const override = conv.ai_mode_override === 'observe' || conv.ai_mode_override === 'draft' ? conv.ai_mode_override : null;
  return {
    botId, botName, botSource,
    mode: override ?? nick.mode,
    modeSource: override ? 'conversation' : nickSrc,
    droppedBotId,
  };
}
