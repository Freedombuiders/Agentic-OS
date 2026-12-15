// Bộ quét sức khỏe Brain OS & kết nối MCP thừa (read-only; chỉ tạo thẻ đề xuất khi được yêu cầu).
import fs from 'node:fs';
import path from 'node:path';
import type {
  BotLearningHealthReport,
  BotLearningOverview,
  BrainHygieneIssue,
  McpConnectionUsageItem,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { loadFolders } from '../brain/folders.js';
import { getConnectionsService } from '../connections/service.js';
import { call, resolveUi, type GenbotDeps } from '../genbot/bots.js';
import { createProposal, listFeedbacks, listProposals } from './service.js';

export const LONG_NOTE_CHARS = 12_000; // ~3.000 token mỗi lần nạp
export const LONG_SOUL_CHARS = 12_000;
export const INBOX_BACKLOG_LIMIT = 20;
export const UNUSED_MIN_AGE_DAYS = 7;
const MAX_WALK_FILES = 20_000;
const SKIP_DIRS = new Set(['node_modules', '.git', '.obsidian', '.trash', 'dist', '.venv', '__pycache__']);
const CONFLICT_RE = /(conflicted copy|sync-conflict|\sconflict(\s|\.)|\(\d+\)\.md$)/i;

function foldVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

function isInboxDirName(name: string): boolean {
  const f = foldVi(name.trim());
  return f === '00 nhap' || f === '00-nhap' || f === 'nhap' || f === 'inbox' || f === 'raw';
}

export interface ScanDeps {
  now?: () => Date;
  genbot?: GenbotDeps;
  skipGenbotSoul?: boolean;
}

/** Đếm lượt gọi của từng kết nối MCP trong `windowDays` ngày qua để gợi ý tắt kết nối thừa (nhẹ context cho GenBot). */
export function scanConnectionsUsage(ctx: ServerContext, windowDays = 30, now: Date = new Date()): McpConnectionUsageItem[] {
  const days = Math.min(365, Math.max(1, Math.floor(windowDays)));
  const sinceIso = new Date(now.getTime() - days * 86_400_000).toISOString();
  const conns = getConnectionsService(ctx).list();

  const statsRows = ctx.db
    .prepare(
      `SELECT connection_id,
              SUM(CASE WHEN at >= ? THEN 1 ELSE 0 END) AS calls_in_window,
              MAX(at) AS last_call_at
       FROM connection_calls
       GROUP BY connection_id`,
    )
    .all(sinceIso) as Array<{ connection_id: string; calls_in_window: number; last_call_at: string | null }>;
  const byConn = new Map(statsRows.map((r) => [r.connection_id, r]));

  return conns.map((c) => {
    const st = byConn.get(c.id);
    const createdMs = Date.parse(c.createdAt);
    const ageDays = Number.isFinite(createdMs) ? Math.max(0, Math.floor((now.getTime() - createdMs) / 86_400_000)) : 0;
    const callsInWindow = Number(st?.calls_in_window ?? 0);
    const suggestRetire = c.enabled && c.allowedCount > 0 && callsInWindow === 0 && ageDays >= UNUSED_MIN_AGE_DAYS;
    return {
      id: c.id,
      name: c.name,
      slug: c.slug,
      enabled: c.enabled,
      status: c.status,
      allowedTools: c.allowedCount,
      totalTools: c.toolCount,
      callsInWindow,
      lastCallAt: st?.last_call_at ?? null,
      ageDays,
      suggestRetire,
    };
  });
}

function walkBrainFolder(folderId: string, folderName: string, rootDir: string): BrainHygieneIssue[] {
  if (!fs.existsSync(rootDir)) return [];
  const issues: BrainHygieneIssue[] = [];
  const inboxCounts = new Map<string, number>();
  let walked = 0;

  const walk = (absDir: string, relDir: string, inInbox: string | null) => {
    if (walked >= MAX_WALK_FILES) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (walked >= MAX_WALK_FILES) break;
      if (ent.name.startsWith('.') || SKIP_DIRS.has(ent.name)) continue;
      if (ent.isSymbolicLink()) continue;
      const abs = path.join(absDir, ent.name);
      const rel = relDir ? `${relDir}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        const nextInbox = inInbox ?? (isInboxDirName(ent.name) ? rel : null);
        walk(abs, rel, nextInbox);
        continue;
      }
      if (!ent.isFile() || !ent.name.toLowerCase().endsWith('.md')) continue;
      walked++;

      if (inInbox) {
        inboxCounts.set(inInbox, (inboxCounts.get(inInbox) ?? 0) + 1);
      }

      if (CONFLICT_RE.test(ent.name)) {
        issues.push({
          kind: 'sync_conflict',
          severity: 'warn',
          folderId,
          path: rel,
          botId: null,
          botName: null,
          label: `File conflict đồng bộ: ${rel}`,
          detail: `Trong kho "${folderName}" có bản sao xung đột đồng bộ, nên gộp hoặc xoá để bot không đọc nhầm hai bản.`,
          metric: 1,
        });
      }

      try {
        const st = fs.statSync(abs);
        // Tránh đọc file quá lớn (>1MB); file >12KB mới cần đo số ký tự chính xác.
        if (st.size >= LONG_NOTE_CHARS) {
          const chars = st.size > 1_000_000 ? st.size : fs.readFileSync(abs, 'utf8').length;
          if (chars > LONG_NOTE_CHARS) {
            issues.push({
              kind: 'long_note',
              severity: 'warn',
              folderId,
              path: rel,
              botId: null,
              botName: null,
              label: `Ghi chú quá dài (${chars.toLocaleString('vi-VN')} ký tự): ${rel}`,
              detail: `Ghi chú vượt ngưỡng ${LONG_NOTE_CHARS.toLocaleString('vi-VN')} ký tự (~3.000 token). Nên tách nhỏ theo mục để bot tra nhanh và tiết kiệm ngữ cảnh.`,
              metric: chars,
            });
          }
        }
      } catch {
        /* bỏ qua file không đọc được */
      }
    }
  };

  walk(rootDir, '', null);

  for (const [inboxRel, count] of inboxCounts.entries()) {
    if (count >= INBOX_BACKLOG_LIMIT) {
      issues.push({
        kind: 'inbox_backlog',
        severity: 'info',
        folderId,
        path: inboxRel,
        botId: null,
        botName: null,
        label: `Thư mục nháp tồn đọng ${count} ghi chú: ${inboxRel}`,
        detail: `Thư mục "${inboxRel}" trong "${folderName}" đang có ${count} file .md (ngưỡng ${INBOX_BACKLOG_LIMIT}). Nên duyệt đưa vào thư mục chính hoặc dọn bản cũ.`,
        metric: count,
      });
    }
  }

  return issues;
}

/** Best-effort kiểm tra độ dài SOUL của bot trong GenBot (nếu GenBot đang mở). */
async function scanGenbotSouls(deps?: GenbotDeps): Promise<BrainHygieneIssue[]> {
  try {
    const ui = await resolveUi(deps ?? {});
    const { status, data } = await call(deps ?? {}, `${ui}/api/bots`);
    if (status < 200 || status >= 300) return [];
    const arr = Array.isArray(data) ? data : data && typeof data === 'object' && Array.isArray((data as { bots?: unknown }).bots) ? (data as { bots: unknown[] }).bots : [];
    const out: BrainHygieneIssue[] = [];
    for (const raw of arr) {
      if (!raw || typeof raw !== 'object') continue;
      const b = raw as Record<string, unknown>;
      const id = typeof b.id === 'string' ? b.id : null;
      const name = typeof b.name === 'string' && b.name.trim() ? b.name.trim() : id;
      const soul = typeof b.soul === 'string' ? b.soul : null;
      if (!id || !name || !soul) continue;
      if (soul.length > LONG_SOUL_CHARS) {
        out.push({
          kind: 'long_soul',
          severity: 'warn',
          folderId: null,
          path: null,
          botId: id,
          botName: name,
          label: `SOUL của bot "${name}" dài ${soul.length.toLocaleString('vi-VN')} ký tự`,
          detail: `SOUL vượt ngưỡng ${LONG_SOUL_CHARS.toLocaleString('vi-VN')} ký tự được nạp ở mọi lượt chat. Nên chuyển phần hướng dẫn chi tiết sang Skill hoặc Brain OS.`,
          metric: soul.length,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function runHealthScan(
  ctx: ServerContext,
  opts: { windowDays?: number; createProposals?: boolean; deps?: ScanDeps } = {},
): Promise<BotLearningHealthReport> {
  const now = (opts.deps?.now ?? (() => new Date()))();
  const windowDays = Math.min(365, Math.max(1, Math.floor(opts.windowDays ?? 30)));
  const connections = scanConnectionsUsage(ctx, windowDays, now);
  const unusedConnections = connections.filter((c) => c.suggestRetire);

  const hygieneIssues: BrainHygieneIssue[] = [];
  for (const f of loadFolders(ctx)) {
    hygieneIssues.push(...walkBrainFolder(f.id, f.name, f.absPath));
  }
  if (!opts.deps?.skipGenbotSoul) {
    hygieneIssues.push(...(await scanGenbotSouls(opts.deps?.genbot)));
  }

  // Sắp xếp: cảnh báo nặng và file lớn nhất lên trước
  hygieneIssues.sort((a, b) => (a.severity === b.severity ? b.metric - a.metric : a.severity === 'warn' ? -1 : 1));

  if (opts.createProposals) {
    for (const c of unusedConnections) {
      createProposal(ctx, {
        kind: 'mcp_retire',
        title: `Tắt kết nối MCP "${c.name}" (0 lượt gọi trong ${windowDays} ngày)`,
        summary: `Kết nối "${c.name}" (/${c.slug}) đang mở ${c.allowedTools} công cụ cho GenBot nhưng chưa được gọi lần nào trong ${windowDays} ngày qua (đã tạo ${c.ageDays} ngày). Tắt bớt giúp nhẹ ngữ cảnh và bot chọn tool chính xác hơn.`,
        targetConnectionId: c.id,
        dedupeKey: `mcp_retire:${c.id}`,
        proposedBy: 'system',
      });
    }

    if (hygieneIssues.length > 0) {
      const top = hygieneIssues.slice(0, 8);
      const bucket = `${hygieneIssues.length}:${top.map((i) => `${i.kind}:${i.path ?? i.botId ?? ''}`).join('|')}`.slice(0, 180);
      createProposal(ctx, {
        kind: 'brain_hygiene',
        title: `Dọn Brain OS & SOUL (${hygieneIssues.length} điểm cần chú ý)`,
        summary: top.map((i) => `• ${i.label}`).join('\n') + (hygieneIssues.length > top.length ? `\n… và ${hygieneIssues.length - top.length} mục khác.` : ''),
        dedupeKey: `brain_hygiene:${bucket}`,
        proposedBy: 'system',
      });
    }
  }

  const hasFindings = unusedConnections.length > 0 || hygieneIssues.length > 0;
  return {
    scannedAt: now.toISOString(),
    windowDays,
    connections,
    unusedConnections,
    hygieneIssues,
    hasFindings,
  };
}

export async function getLearningOverview(
  ctx: ServerContext,
  opts: { windowDays?: number; feedbackStatus?: 'open' | 'processed' | 'dismissed' | 'all'; deps?: ScanDeps } = {},
): Promise<BotLearningOverview> {
  const health = await runHealthScan(ctx, { windowDays: opts.windowDays ?? 30, createProposals: false, deps: opts.deps });
  const feedbacks = listFeedbacks(ctx, { status: opts.feedbackStatus ?? 'open', limit: 80 });
  const proposals = listProposals(ctx, { status: 'all', limit: 60 });

  const openRows = ctx.db
    .prepare("SELECT area, action, COUNT(*) AS n FROM bot_feedback_events WHERE status = 'open' GROUP BY area, action")
    .all() as Array<{ area: string; action: string; n: number }>;
  let openFeedbacks = 0;
  let editedCareDrafts = 0;
  let discardedCareDrafts = 0;
  let rejectedApprovals = 0;
  for (const r of openRows) {
    openFeedbacks += r.n;
    if (r.area === 'care' && r.action === 'edited') editedCareDrafts += r.n;
    if (r.area === 'care' && r.action === 'discarded') discardedCareDrafts += r.n;
    if (r.action === 'rejected') rejectedApprovals += r.n;
  }

  const openProposals = proposals.filter((p) => p.status === 'open').length;

  return {
    stats: {
      openFeedbacks,
      editedCareDrafts,
      discardedCareDrafts,
      rejectedApprovals,
      openProposals,
      unusedConnections: health.unusedConnections.length,
      hygieneIssues: health.hygieneIssues.length,
    },
    feedbacks,
    proposals,
    health,
  };
}
