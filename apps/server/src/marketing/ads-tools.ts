// Công cụ MCP "aios" cho quảng cáo Meta: bot xem số liệu (ads_overview) và đề xuất thao tác (ads_propose).
import { z } from 'zod';
import type { Tool } from '../mcp/tools.js';
import { getMarketingService, MarketingError } from './service.js';

const r2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);

export const ADS_TOOLS: Tool[] = [
  {
    name: 'ads_overview',
    description: 'Xem quảng cáo Meta của chủ (chỉ đọc). Gọi TRƯỚC khi đề xuất thao tác. Không có accountId: trả danh sách tài khoản (id, tên, tiền tệ, nguồn, canWrite, chế độ agent, mục tiêu CPA, ngân sách tháng). Có accountId: KPI (chi tiêu, kết quả, CPA, CTR) trong days ngày (7, 14 hoặc 30, mặc định 7), từng chiến dịch kèm nhóm quảng cáo (trạng thái, ngân sách ngày, chi tiêu, kết quả, CPA, CTR), khuyến nghị đang mở theo luật, thao tác đang chờ duyệt, chế độ và giới hạn của agent. Mọi số tiền ở đơn vị chính của tiền tệ tài khoản (VND, USD…). Dữ liệu là số đã đồng bộ, không bịa thêm.',
    schema: z.object({ accountId: z.string().max(64).optional(), days: z.union([z.literal(7), z.literal(14), z.literal(30)]).optional() }),
    run: (async (ctx, a: { accountId?: string; days?: 7 | 14 | 30 }) => {
      const svc = getMarketingService(ctx);
      if (!a.accountId) {
        return {
          accounts: (await svc.ads.listAccounts()).map((x) => ({
            id: x.id, name: x.name, currency: x.currency, source: x.source, canWrite: x.canWrite, mode: x.agent.mode,
            targetCpa: x.targetCpa, monthlyBudget: x.monthlyBudget, pendingActions: x.pendingActions, lastSyncedAt: x.lastSyncedAt, syncError: x.syncError,
          })),
        };
      }
      const days = a.days ?? 7;
      const acc = (await svc.ads.listAccounts()).find((x) => x.id === a.accountId);
      if (!acc) return { ok: false, error: 'Không tìm thấy tài khoản quảng cáo. Gọi ads_overview không có accountId để xem danh sách.' };
      const ov = await svc.ads.overview(acc.id, days, true);
      const sets = await svc.ads.adsets(acc.id, days);
      const row = (e: { externalId: string; name: string; status: string; dailyBudget: number | null; kpis: { spend: number; results: number; cpa: number | null; ctr: number | null } }) => ({
        id: e.externalId, name: e.name, status: e.status, dailyBudget: e.dailyBudget, spend: r2(e.kpis.spend), results: e.kpis.results, cpa: r2(e.kpis.cpa), ctrPct: r2(e.kpis.ctr),
      });
      return {
        account: { id: acc.id, name: acc.name, currency: acc.currency, source: acc.source, canWrite: acc.canWrite, targetCpa: acc.targetCpa, monthlyBudget: acc.monthlyBudget, resultType: acc.resultType },
        range: { from: ov.from, to: ov.to, days },
        kpis: { spend: r2(ov.kpis.spend), results: ov.kpis.results, cpa: r2(ov.kpis.cpa), ctrPct: r2(ov.kpis.ctr), impressions: ov.kpis.impressions, clicks: ov.kpis.clicks },
        previousKpis: ov.previous ? { spend: r2(ov.previous.spend), results: ov.previous.results, cpa: r2(ov.previous.cpa) } : null,
        campaigns: ov.campaigns.map((c) => ({ ...row(c), adsets: sets.filter((s) => s.parentExternalId === c.externalId).map(row) })),
        recommendations: (await svc.ads.listRecommendations(acc.id, 'open')).map((x) => ({ id: x.id, level: x.level, entityId: x.entityExternalId, entityName: x.entityName, action: x.action, rule: x.rule, reason: x.reason })),
        pendingActions: (await svc.actions.list({ accountId: acc.id, status: 'pending' })).map((x) => ({ id: x.id, level: x.level, entityId: x.entityExternalId, entityName: x.entityName, kind: x.kind, fromBudget: x.fromBudget, toBudget: x.toBudget, source: x.source, reason: x.reason })),
        agent: { mode: acc.agent.mode, maxStepPct: acc.agent.maxStepPct, maxDailyBudget: acc.agent.maxDailyBudget, note: 'Chế độ auto: chỉ tắt luôn được; bật lại luôn chờ duyệt; ngân sách đổi tối đa maxStepPct% mỗi lần, không quá maxDailyBudget, mỗi đối tượng tự tăng 1 lần/3 ngày.' },
      };
    }) as Tool['run'],
  },
  {
    name: 'ads_propose',
    description: 'Đề xuất MỘT thao tác lên quảng cáo Meta: kind = pause (tắt), resume (bật lại) hoặc budget (đổi ngân sách ngày sang toBudget, đơn vị chính của tiền tệ tài khoản). KHÔNG phải lệnh chắc chắn chạy: chế độ agent của chủ quyết định, manual hoặc approve thì chờ chủ duyệt, auto thì chạy ngay nếu trong giới hạn (resume luôn chờ duyệt). Kết quả trả status pending | applied | failed kèm lý do; báo đúng status cho chủ, đừng nói đã chạy khi còn pending. Phải gọi ads_overview trước và ghi reason bằng tiếng Việt kèm số liệu thật. Chỉ tắt/bật/đổi ngân sách, không xoá. entityExternalId là id chiến dịch/nhóm quảng cáo lấy từ ads_overview.',
    schema: z.object({
      accountId: z.string().min(1).max(64),
      level: z.enum(['campaign', 'adset']),
      entityExternalId: z.string().min(1).max(64),
      kind: z.enum(['pause', 'resume', 'budget']),
      toBudget: z.number().positive().optional().describe('Ngân sách ngày mới (bắt buộc khi kind = budget)'),
      reason: z.string().trim().min(1).max(1000),
    }),
    run: (async (ctx, a: { accountId: string; level: 'campaign' | 'adset'; entityExternalId: string; kind: 'pause' | 'resume' | 'budget'; toBudget?: number; reason: string }) => {
      if (a.kind === 'budget' && a.toBudget === undefined) return { ok: false, error: 'Thiếu toBudget cho kind = budget.' };
      try {
        const op = await getMarketingService(ctx).actions.propose(a.accountId, { level: a.level, entityExternalId: a.entityExternalId, kind: a.kind, toBudget: a.toBudget, reason: a.reason }, { source: 'bot' });
        if (!op) return { ok: false, error: 'Không tạo được đề xuất.' };
        const note = op.status === 'applied' ? 'Đã áp dụng lên Meta (chế độ tự động, trong giới hạn).'
          : op.status === 'pending' ? 'Đang chờ chủ duyệt trong AIOS › Quảng cáo.'
          : op.status === 'failed' ? `Áp dụng lỗi: ${op.error ?? 'không rõ'}` : `Trạng thái: ${op.status}.`;
        return { ok: true, actionId: op.id, status: op.status, entity: op.entityName, kind: op.kind, fromBudget: op.fromBudget, toBudget: op.toBudget, note, reason: op.reason };
      } catch (e) {
        if (e instanceof MarketingError) return { ok: false, error: e.message };
        throw e;
      }
    }) as Tool['run'],
  },
];
