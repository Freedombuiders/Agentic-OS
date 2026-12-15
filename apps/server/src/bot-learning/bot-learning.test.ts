import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { saveFolders } from '../brain/folders.js';
import { createProposal, decideProposal, listFeedbacks, recordFeedback } from './service.js';
import { getLearningOverview, LONG_NOTE_CHARS, runHealthScan } from './scanner.js';
import { BOT_LEARNING_TOOLS } from './tools.js';
import { botLearningRoutes } from './routes.js';

const dirs: string[] = [];

function mkCtx(): { ctx: ServerContext; vaultDir: string } {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aios-bot-learning-'));
  dirs.push(tmp);
  const dataDir = path.join(tmp, 'data');
  const vaultDir = path.join(tmp, 'vault');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(vaultDir, { recursive: true });
  const ctx: ServerContext = {
    db: openDb(':memory:'),
    dataDir,
    log: () => {},
  };
  saveFolders(ctx, [{ id: 'chinh', name: 'Brain OS', path: vaultDir, absPath: vaultDir }]);
  return { ctx, vaultDir };
}

afterEach(() => {
  while (dirs.length) {
    fs.rmSync(dirs.pop()!, { recursive: true, force: true });
  }
});

describe('bot-learning service & scanner', () => {
  it('records edited and discarded feedback and skips unchanged edits', () => {
    const { ctx } = mkCtx();
    expect(recordFeedback(ctx, { area: 'care', action: 'edited', originalText: 'Chào bạn', finalText: 'Chào bạn' })).toBeNull();

    const edited = recordFeedback(ctx, {
      area: 'care',
      action: 'edited',
      botId: 'bot',
      sourceRef: 'care_draft:1',
      contextSummary: 'Khách: Lan · Hỏi: size 37 còn không',
      originalText: 'Bên em hết size 37 rồi ạ.',
      finalText: 'Dạ mẫu này size 37 đang tạm hết, chị xem mẫu tương tự nhé ạ.',
    });
    expect(edited?.action).toBe('edited');

    const discarded = recordFeedback(ctx, {
      area: 'care',
      action: 'discarded',
      botId: 'bot',
      originalText: 'Giảm 50% luôn nhé',
      reason: 'Sai chính sách giảm giá',
    });
    expect(discarded?.action).toBe('discarded');
    expect(listFeedbacks(ctx, { status: 'open' })).toHaveLength(2);
  });

  it('detects unused MCP connections (older than 7 days with 0 calls) and disables them when proposal is applied', async () => {
    const { ctx } = mkCtx();
    const now = new Date('2026-12-15T10:00:00Z');
    const oldDate = new Date('2026-11-01T10:00:00Z').toISOString();
    const freshDate = new Date('2026-12-13T10:00:00Z').toISOString();
    const toolsJson = JSON.stringify([{ name: 'search_docs', description: 'Search' }]);

    // Kết nối cũ, chưa bao giờ gọi → gợi ý tắt
    ctx.db
      .prepare(
        `INSERT INTO connections (id, name, slug, transport, url, auth_type, perm, enabled, status, tools_json, created_at, updated_at)
         VALUES (?, ?, ?, 'http', 'https://a.example/mcp', 'none', 'read', 1, 'ok', ?, ?, ?)`,
      )
      .run('cn_idle', 'Notion cũ', 'notion', toolsJson, oldDate, oldDate);

    // Kết nối cũ nhưng mới được gọi → không gợi ý tắt
    ctx.db
      .prepare(
        `INSERT INTO connections (id, name, slug, transport, url, auth_type, perm, enabled, status, tools_json, created_at, updated_at)
         VALUES (?, ?, ?, 'http', 'https://b.example/mcp', 'none', 'read', 1, 'ok', ?, ?, ?)`,
      )
      .run('cn_active', 'Linear', 'linear', toolsJson, oldDate, oldDate);
    ctx.db
      .prepare('INSERT INTO connection_calls (connection_id, tool, cls, allowed, ok, ms, by, at) VALUES (?, ?, ?, 1, 1, 50, ?, ?)')
      .run('cn_active', 'search_docs', 'read', 'bot', '2026-12-10T10:00:00Z');

    // Kết nối mới tạo 2 ngày → bỏ qua (chưa đủ 7 ngày)
    ctx.db
      .prepare(
        `INSERT INTO connections (id, name, slug, transport, url, auth_type, perm, enabled, status, tools_json, created_at, updated_at)
         VALUES (?, ?, ?, 'http', 'https://c.example/mcp', 'none', 'read', 1, 'ok', ?, ?, ?)`,
      )
      .run('cn_new', 'GitHub mới', 'github', toolsJson, freshDate, freshDate);

    const report = await runHealthScan(ctx, { windowDays: 30, createProposals: true, deps: { now: () => now, skipGenbotSoul: true } });
    expect(report.unusedConnections.map((c) => c.id)).toEqual(['cn_idle']);
    expect(report.hasFindings).toBe(true);

    // Quét lần 2 không tạo trùng proposal nhờ dedupeKey
    await runHealthScan(ctx, { windowDays: 30, createProposals: true, deps: { now: () => now, skipGenbotSoul: true } });
    const overview = await getLearningOverview(ctx, { deps: { now: () => now, skipGenbotSoul: true } });
    const retireProposals = overview.proposals.filter((p) => p.kind === 'mcp_retire');
    expect(retireProposals).toHaveLength(1);

    // Chủ bấm duyệt áp dụng → kết nối bị tắt (enabled = 0)
    const applied = await decideProposal(ctx, retireProposals[0]!.id, 'apply');
    expect(applied.status).toBe('applied');
    const row = ctx.db.prepare('SELECT enabled FROM connections WHERE id = ?').get('cn_idle') as { enabled: number };
    expect(row.enabled).toBe(0);
  });

  it('detects Brain OS hygiene issues (long note, sync conflict, inbox backlog)', async () => {
    const { ctx, vaultDir } = mkCtx();
    fs.writeFileSync(path.join(vaultDir, 'sop-dai.md'), 'A'.repeat(LONG_NOTE_CHARS + 500), 'utf8');
    fs.writeFileSync(path.join(vaultDir, 'gia-san-pham (conflicted copy 2026).md'), 'conflict', 'utf8');
    const inbox = path.join(vaultDir, '00 Nháp');
    fs.mkdirSync(inbox, { recursive: true });
    for (let i = 1; i <= 21; i++) {
      fs.writeFileSync(path.join(inbox, `nhap-${i}.md`), `# Nháp ${i}`, 'utf8');
    }

    const report = await runHealthScan(ctx, { deps: { skipGenbotSoul: true } });
    const kinds = new Set(report.hygieneIssues.map((i) => i.kind));
    expect(kinds.has('long_note')).toBe(true);
    expect(kinds.has('sync_conflict')).toBe(true);
    expect(kinds.has('inbox_backlog')).toBe(true);
  });

  it('applies brain_note and memory proposals and marks linked feedbacks as processed', async () => {
    const { ctx, vaultDir } = mkCtx();
    const fb = recordFeedback(ctx, {
      area: 'care',
      action: 'edited',
      originalText: 'Hết hàng rồi',
      finalText: 'Dạ mẫu này đang tạm hết, chị xem mẫu tương tự nhé ạ.',
    })!;

    // Đề xuất viết ghi chú Brain OS qua MCP tool
    const proposeTool = BOT_LEARNING_TOOLS.find((t) => t.name === 'hoc_bot_de_xuat')!;
    const mcpRes = (await proposeTool.run(
      ctx,
      {
        kind: 'brain_note',
        title: 'Bổ sung mẫu câu khi hết size',
        summary: 'Chủ sửa 3 nháp CSKH theo hướng gợi ý mẫu tương tự thay vì báo hết hàng cụt lủn.',
        targetFolder: 'chinh',
        targetPath: '00 Nháp/quy-tac-bao-het-size.md',
        proposedContent: '# Quy tắc báo hết size\n\nLuôn gợi ý 1-2 mẫu tương tự khi hết size.\n',
        evidenceFeedbackIds: [fb.id],
        bot: 'Jarvis',
      } as never,
    )) as { ok: boolean; proposalId: number };
    expect(mcpRes.ok).toBe(true);

    const applied = await decideProposal(ctx, mcpRes.proposalId, 'apply');
    expect(applied.status).toBe('applied');
    expect(fs.readFileSync(path.join(vaultDir, '00 Nháp', 'quy-tac-bao-het-size.md'), 'utf8')).toContain('gợi ý 1-2 mẫu tương tự');
    expect(listFeedbacks(ctx, { status: 'open' })).toHaveLength(0);
    expect(listFeedbacks(ctx, { status: 'processed' })).toHaveLength(1);

    // Đề xuất ghi vào Bộ nhớ
    const { proposal: memProp } = createProposal(ctx, {
      kind: 'memory',
      title: 'Không báo hết hàng cụt lủn',
      summary: 'Khi hết size luôn gợi ý mẫu thay thế gần nhất.',
      memoryType: 'so-thich',
      proposedContent: 'Khi hết size sản phẩm, luôn xin lỗi nhẹ và gợi ý 1-2 mẫu tương tự thay vì chỉ trả lời hết hàng.',
      proposedBy: 'bot:Jarvis',
    });
    const memApplied = await decideProposal(ctx, memProp.id, 'apply');
    expect(memApplied.status).toBe('applied');
  });

  it('serves HTTP overview, scan, and proposal decide endpoints', async () => {
    const { ctx } = mkCtx();
    const app = botLearningRoutes(ctx, { scan: { skipGenbotSoul: true } });

    const r1 = await app.request('/overview');
    expect(r1.status).toBe(200);
    const body = (await r1.json()) as { stats: { openProposals: number } };
    expect(body.stats.openProposals).toBe(0);

    const r2 = await app.request('/proposals', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        kind: 'brain_hygiene',
        title: 'Dọn thư mục nháp',
        summary: 'Còn 20 file nháp cũ',
      }),
    });
    expect(r2.status).toBe(201);
    const { proposal } = (await r2.json()) as { proposal: { id: number } };

    const r3 = await app.request(`/proposals/${proposal.id}/decide`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'dismiss' }),
    });
    expect(r3.status).toBe(200);
    const decided = (await r3.json()) as { proposal: { status: string } };
    expect(decided.proposal.status).toBe('dismissed');
  });
});
