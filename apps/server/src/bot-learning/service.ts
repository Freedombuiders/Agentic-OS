// Lưu trữ & xử lý Vòng lặp tự học gọn cho GenBot:
// - Ghi phản hồi khi chủ sửa nháp AI hoặc từ chối duyệt.
// - Quản lý hàng chờ đề xuất (cập nhật SOP Brain OS, ghi Bộ nhớ, tắt kết nối MCP thừa) — chủ duyệt mới áp dụng.
import type {
  BotFeedbackAction,
  BotFeedbackArea,
  BotFeedbackEvent,
  BotFeedbackStatus,
  BotLearningProposal,
  BotLearningProposalCreateInput,
  BotLearningProposalKind,
  BotLearningProposalStatus,
  MemoryType,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { remember } from '../brain/memory.js';
import { writeNote } from '../brain/notes.js';
import { DEFAULT_FOLDER_ID } from '../brain/folders.js';
import { getConnectionsService } from '../connections/service.js';

export class BotLearningError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 | 500 = 400,
  ) {
    super(message);
  }
}

export interface RecordFeedbackInput {
  area: BotFeedbackArea;
  action: BotFeedbackAction;
  botId?: string | null;
  sourceRef?: string | null;
  contextSummary?: string | null;
  originalText: string;
  finalText?: string | null;
  reason?: string | null;
}

interface FeedbackRow {
  id: number;
  area: BotFeedbackArea;
  action: BotFeedbackAction;
  bot_id: string | null;
  source_ref: string | null;
  context_summary: string | null;
  original_text: string;
  final_text: string | null;
  reason: string | null;
  status: BotFeedbackStatus;
  created_at: string;
}

interface ProposalRow {
  id: number;
  kind: BotLearningProposalKind;
  title: string;
  summary: string;
  target_folder: string | null;
  target_path: string | null;
  target_connection_id: string | null;
  memory_type: MemoryType | null;
  proposed_content: string | null;
  evidence_json: string;
  dedupe_key: string | null;
  proposed_by: string;
  status: BotLearningProposalStatus;
  error: string | null;
  created_at: string;
  decided_at: string | null;
}

const clip = (s: string | null | undefined, max: number): string | null => {
  if (s === null || s === undefined) return null;
  const t = s.trim();
  if (!t) return null;
  return t.length > max ? t.slice(0, max) : t;
};

function toFeedback(r: FeedbackRow): BotFeedbackEvent {
  return {
    id: r.id,
    area: r.area,
    action: r.action,
    botId: r.bot_id,
    sourceRef: r.source_ref,
    contextSummary: r.context_summary,
    originalText: r.original_text,
    finalText: r.final_text,
    reason: r.reason,
    status: r.status,
    createdAt: r.created_at,
  };
}

function parseEvidence(raw: string): number[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? arr.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0) : [];
  } catch {
    return [];
  }
}

function toProposal(r: ProposalRow): BotLearningProposal {
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    summary: r.summary,
    targetFolder: r.target_folder,
    targetPath: r.target_path,
    targetConnectionId: r.target_connection_id,
    memoryType: r.memory_type,
    proposedContent: r.proposed_content,
    evidenceFeedbackIds: parseEvidence(r.evidence_json),
    proposedBy: r.proposed_by,
    status: r.status,
    error: r.error,
    createdAt: r.created_at,
    decidedAt: r.decided_at,
  };
}

/** Ghi lại một lần chủ sửa nháp hoặc từ chối duyệt. Không bao giờ ném lỗi làm gián đoạn luồng chính. */
export function recordFeedback(ctx: ServerContext, input: RecordFeedbackInput): BotFeedbackEvent | null {
  try {
    const orig = input.originalText.trim();
    if (!orig) return null;
    const fin = input.finalText !== undefined && input.finalText !== null ? input.finalText.trim() : null;
    if (input.action === 'edited' && (!fin || fin === orig)) return null;

    const info = ctx.db
      .prepare(
        `INSERT INTO bot_feedback_events
          (area, action, bot_id, source_ref, context_summary, original_text, final_text, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.area,
        input.action,
        clip(input.botId, 120),
        clip(input.sourceRef, 160),
        clip(input.contextSummary, 500),
        orig.slice(0, 8000),
        fin ? fin.slice(0, 8000) : null,
        clip(input.reason, 500),
      );
    const row = ctx.db.prepare('SELECT * FROM bot_feedback_events WHERE id = ?').get(Number(info.lastInsertRowid)) as FeedbackRow | undefined;
    return row ? toFeedback(row) : null;
  } catch (e) {
    ctx.log(`bot-learning: không ghi được phản hồi: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

export function listFeedbacks(
  ctx: ServerContext,
  opts: { status?: BotFeedbackStatus | 'all'; area?: BotFeedbackArea; days?: number; limit?: number } = {},
): BotFeedbackEvent[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (opts.status && opts.status !== 'all') {
    where.push('status = ?');
    args.push(opts.status);
  }
  if (opts.area) {
    where.push('area = ?');
    args.push(opts.area);
  }
  if (opts.days && opts.days > 0) {
    where.push("created_at >= datetime('now', ?)");
    args.push(`-${Math.min(365, Math.floor(opts.days))} days`);
  }
  const limit = Math.min(200, Math.max(1, opts.limit ?? 60));
  const rows = ctx.db
    .prepare(
      `SELECT * FROM bot_feedback_events
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY id DESC LIMIT ?`,
    )
    .all(...args, limit) as FeedbackRow[];
  return rows.map(toFeedback);
}

export function setFeedbackStatus(ctx: ServerContext, id: number, status: BotFeedbackStatus): BotFeedbackEvent {
  const existing = ctx.db.prepare('SELECT * FROM bot_feedback_events WHERE id = ?').get(id) as FeedbackRow | undefined;
  if (!existing) throw new BotLearningError('Không tìm thấy mục phản hồi này.', 404);
  ctx.db.prepare('UPDATE bot_feedback_events SET status = ? WHERE id = ?').run(status, id);
  const updated = ctx.db.prepare('SELECT * FROM bot_feedback_events WHERE id = ?').get(id) as FeedbackRow;
  return toFeedback(updated);
}

export function createProposal(ctx: ServerContext, input: BotLearningProposalCreateInput): { proposal: BotLearningProposal; created: boolean } {
  if (input.kind === 'brain_note' && (!input.targetPath?.trim() || !input.proposedContent?.trim())) {
    throw new BotLearningError('Đề xuất ghi chú Brain cần targetPath (.md) và proposedContent.', 400);
  }
  if (input.kind === 'memory' && !(input.proposedContent?.trim() || input.summary.trim())) {
    throw new BotLearningError('Đề xuất ghi Bộ nhớ cần nội dung cần nhớ.', 400);
  }
  if (input.kind === 'mcp_retire' && !input.targetConnectionId?.trim()) {
    throw new BotLearningError('Đề xuất tắt kết nối MCP cần targetConnectionId.', 400);
  }

  const dedupe = clip(input.dedupeKey, 200);
  const evidenceJson = JSON.stringify([...new Set(input.evidenceFeedbackIds ?? [])]);

  if (dedupe) {
    const dup = ctx.db
      .prepare("SELECT * FROM bot_learning_proposals WHERE dedupe_key = ? AND status = 'open' ORDER BY id DESC LIMIT 1")
      .get(dedupe) as ProposalRow | undefined;
    if (dup) {
      ctx.db
        .prepare('UPDATE bot_learning_proposals SET title = ?, summary = ?, proposed_content = COALESCE(?, proposed_content), evidence_json = ? WHERE id = ?')
        .run(input.title, input.summary, input.proposedContent ?? null, evidenceJson, dup.id);
      const refreshed = ctx.db.prepare('SELECT * FROM bot_learning_proposals WHERE id = ?').get(dup.id) as ProposalRow;
      return { proposal: toProposal(refreshed), created: false };
    }
  }

  const info = ctx.db
    .prepare(
      `INSERT INTO bot_learning_proposals
        (kind, title, summary, target_folder, target_path, target_connection_id, memory_type, proposed_content, evidence_json, dedupe_key, proposed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.kind,
      input.title,
      input.summary,
      clip(input.targetFolder, 80),
      clip(input.targetPath, 400),
      clip(input.targetConnectionId, 80),
      input.memoryType ?? null,
      input.proposedContent ?? null,
      evidenceJson,
      dedupe,
      clip(input.proposedBy, 80) ?? 'system',
    );

  const row = ctx.db.prepare('SELECT * FROM bot_learning_proposals WHERE id = ?').get(Number(info.lastInsertRowid)) as ProposalRow;
  return { proposal: toProposal(row), created: true };
}

export function listProposals(
  ctx: ServerContext,
  opts: { status?: BotLearningProposalStatus | 'all'; limit?: number } = {},
): BotLearningProposal[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (opts.status && opts.status !== 'all') {
    where.push('status = ?');
    args.push(opts.status);
  }
  const limit = Math.min(200, Math.max(1, opts.limit ?? 60));
  const rows = ctx.db
    .prepare(
      `SELECT * FROM bot_learning_proposals
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC LIMIT ?`,
    )
    .all(...args, limit) as ProposalRow[];
  return rows.map(toProposal);
}

/** Duyệt & áp dụng (hoặc bỏ qua) một đề xuất tự học. */
export async function decideProposal(ctx: ServerContext, id: number, decision: 'apply' | 'dismiss'): Promise<BotLearningProposal> {
  const row = ctx.db.prepare('SELECT * FROM bot_learning_proposals WHERE id = ?').get(id) as ProposalRow | undefined;
  if (!row) throw new BotLearningError('Không tìm thấy đề xuất này.', 404);
  if (row.status !== 'open') throw new BotLearningError('Đề xuất này đã được xử lý rồi.', 409);

  const now = new Date().toISOString();
  if (decision === 'dismiss') {
    ctx.db.prepare("UPDATE bot_learning_proposals SET status = 'dismissed', decided_at = ?, error = NULL WHERE id = ?").run(now, id);
    const updated = ctx.db.prepare('SELECT * FROM bot_learning_proposals WHERE id = ?').get(id) as ProposalRow;
    return toProposal(updated);
  }

  try {
    if (row.kind === 'mcp_retire') {
      if (!row.target_connection_id) throw new BotLearningError('Thiếu mã kết nối MCP cần tắt.', 400);
      await getConnectionsService(ctx).update(row.target_connection_id, { enabled: false });
    } else if (row.kind === 'memory') {
      const text = (row.proposed_content || row.summary).trim();
      const res = remember(ctx, { type: row.memory_type ?? 'so-thich', title: row.title, text }, 'owner');
      if (!res.item && res.message) {
        // Trường hợp trùng nội dung hoặc thư mục bộ nhớ chưa sẵn sàng
        if (res.message.includes('Chưa có thư mục')) throw new BotLearningError(res.message, 400);
      }
    } else if (row.kind === 'brain_note') {
      if (!row.target_path || !row.proposed_content) {
        throw new BotLearningError('Đề xuất thiếu đường dẫn hoặc nội dung ghi chú Brain.', 400);
      }
      writeNote(
        ctx,
        row.target_folder || DEFAULT_FOLDER_ID,
        row.target_path,
        row.proposed_content,
        { overwrite: true, message: `Cập nhật từ vòng tự học: ${row.title}` },
        { kind: 'owner' },
      );
    }
    // brain_hygiene: đánh dấu đã ghi nhận/xử lý.
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    ctx.db.prepare('UPDATE bot_learning_proposals SET error = ? WHERE id = ?').run(msg.slice(0, 400), id);
    if (e instanceof BotLearningError) throw e;
    throw new BotLearningError(msg, 400);
  }

  const evidenceIds = parseEvidence(row.evidence_json);
  ctx.db.transaction(() => {
    ctx.db.prepare("UPDATE bot_learning_proposals SET status = 'applied', decided_at = ?, error = NULL WHERE id = ?").run(now, id);
    if (evidenceIds.length) {
      const stmt = ctx.db.prepare("UPDATE bot_feedback_events SET status = 'processed' WHERE id = ? AND status = 'open'");
      for (const fid of evidenceIds) stmt.run(fid);
    }
  })();

  const updated = ctx.db.prepare('SELECT * FROM bot_learning_proposals WHERE id = ?').get(id) as ProposalRow;
  return toProposal(updated);
}
