// Công cụ MCP "aios" mở rộng: giúp mọi bot GenBot (CEO, Jarvis, Marketing, Sales, Ops) đọc & hỏi đáp được
// toàn bộ dữ liệu của Founder Agentic OS — Mission Control, Agent Tasks, CRM, Sản phẩm, Gói phần mềm,
// Bán hàng đa kênh (Commerce), Chăm sóc khách hàng (Care), Bài đăng Social, Dream 100, Thumbnails và cây Brain.
// Tất cả là công cụ chỉ đọc (read-only), có giới hạn số lượng để trả lời nhanh và gọn ngữ cảnh.
import { z } from 'zod';
import {
  AGENT_TASK_KINDS,
  AGENT_TASK_STATUSES,
  COM_CHANNEL_IDS,
  COM_ORDER_STATUSES,
  CRM_CONTRACT_STATUSES,
  CRM_LIFECYCLES,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from './tools.js';
import { getAgentTask, listAgentTasks } from '../agent-tasks/service.js';
import { loadFolders } from '../brain/folders.js';
import { tree as brainTree } from '../brain/index.js';
import { listAgents, listRoutes } from '../care/agents.js';
import {
  getOrder as getComOrder,
  inventory as comInventory,
  listOrders as listComOrders,
  lowStock as comLowStock,
  stockLookup as comStockLookup,
  summary as comSummary,
} from '../commerce/repo.js';
import {
  companyDetail,
  contactDetail,
  listCompanies,
  listContacts,
  listContracts,
  listDeals,
  listTasks as listCrmTasks,
  stats as crmStats,
} from '../crm/repo.js';
import { missionControlOverview } from '../mission-control/routes.js';
import { listProducts, readProduct } from '../products/brain.js';
import { listThumbnailJobs } from '../thumbnails/service.js';

const tool = <S extends z.ZodType>(
  name: string,
  description: string,
  schema: S,
  run: (ctx: ServerContext, args: z.infer<S>) => unknown | Promise<unknown>,
): Tool => ({ name, description, schema, run: run as Tool['run'] });

const clip = (s: string | null | undefined, max: number) => {
  const v = (s ?? '').trim();
  return v.length > max ? `${v.slice(0, max - 1)}…` : v;
};

export const SYSTEM_TOOLS: Tool[] = [
  // ─── Mission Control & Agent Tasks ───
  tool(
    'mission_control_overview',
    'Mission Control: tổng quan toàn bộ Founder Agentic OS trong N ngày gần đây (CRM, doanh thu/chi phí/dòng tiền/runway, công nợ, chăm sóc khách, nội dung Kane, Dream 100, kênh mạng xã hội, hiệu suất đội bot AI, Kho kiến thức, gói đăng ký). Gọi khi chủ hỏi tổng quan tình hình công ty hoặc so sánh nhiều mảng cùng lúc.',
    z.object({ days: z.number().int().min(1).max(90).default(7).describe('Số ngày gần đây (mặc định 7, tối đa 90)') }),
    (ctx, a) => missionControlOverview(ctx, a.days),
  ),

  tool(
    'agent_tasks_list',
    'Danh sách việc đã giao cho các bot AI trong hệ thống (mới nhất trước), lọc theo trạng thái (sent/needs_approval/done/error), loại việc hoặc botId. Gọi khi chủ hỏi bot đang làm việc gì, có việc nào lỗi hoặc chờ duyệt.',
    z.object({
      status: z.enum(AGENT_TASK_STATUSES).optional(),
      kind: z.enum(AGENT_TASK_KINDS).optional(),
      botId: z.string().trim().max(80).optional(),
      limit: z.number().int().min(1).max(100).default(25),
    }),
    (ctx, a) => listAgentTasks(ctx, a),
  ),

  tool(
    'agent_task_get',
    'Chi tiết đầy đủ một tác vụ đã giao cho bot theo id (gồm lời giao gốc, trạng thái, lỗi, luồng chat GenBot và contentId nếu có).',
    z.object({ id: z.string().trim().min(1).max(60) }),
    (ctx, a) => getAgentTask(ctx, a.id) ?? { error: 'Không tìm thấy tác vụ này.' },
  ),

  // ─── CRM (Khách hàng, Công ty, Cơ hội, Hợp đồng, Công việc) ───
  tool(
    'crm_overview',
    'CRM: thống kê bán hàng tổng quan — tổng khách/công ty, giá trị pipeline đang mở theo từng giai đoạn, deal thắng/thua, hợp đồng & công nợ phải thu trong khoảng ngày from..to (YYYY-MM-DD, bỏ trống lấy mặc định).',
    z.object({
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }),
    (ctx, a) => crmStats(ctx.db, a.from, a.to),
  ),

  tool(
    'crm_contacts_list',
    'CRM: tìm kiếm / liệt kê khách hàng và người liên hệ theo tên, SĐT, email (q), vòng đời (lifecycle), nguồn (source), nhãn (tag) hoặc người phụ trách (owner). Dùng id trả về để gọi crm_contact_get xem chi tiết.',
    z.object({
      q: z.string().trim().max(120).optional(),
      lifecycle: z.enum(CRM_LIFECYCLES).optional(),
      source: z.string().trim().max(80).optional(),
      owner: z.string().trim().max(80).optional(),
      tag: z.string().trim().max(60).optional(),
      limit: z.number().int().min(1).max(100).default(25),
    }),
    (ctx, a) => listContacts(ctx.db, a),
  ),

  tool(
    'crm_contact_get',
    'CRM: hồ sơ chi tiết 1 khách hàng theo id (thông tin liên hệ, công ty, deals, hợp đồng, công việc, lịch sử tương tác và liên kết kênh chat).',
    z.object({ id: z.number().int().positive() }),
    (ctx, a) => contactDetail(ctx.db, a.id),
  ),

  tool(
    'crm_companies_list',
    'CRM: tìm kiếm / liệt kê công ty khách hàng theo tên, mã số thuế, ngành, SĐT, email (q), owner hoặc tag.',
    z.object({
      q: z.string().trim().max(120).optional(),
      owner: z.string().trim().max(80).optional(),
      tag: z.string().trim().max(60).optional(),
      limit: z.number().int().min(1).max(100).default(25),
    }),
    (ctx, a) => listCompanies(ctx.db, a),
  ),

  tool(
    'crm_company_get',
    'CRM: hồ sơ chi tiết 1 công ty theo id (danh sách người liên hệ, deals, hợp đồng, lịch sử hoạt động).',
    z.object({ id: z.number().int().positive() }),
    (ctx, a) => companyDetail(ctx.db, a.id),
  ),

  tool(
    'crm_deals_list',
    'CRM: tìm kiếm / liệt kê cơ hội bán hàng (deals) theo từ khoá (q), giai đoạn (stage), người phụ trách (owner) hoặc khách/công ty.',
    z.object({
      q: z.string().trim().max(120).optional(),
      stage: z.string().trim().max(60).optional(),
      owner: z.string().trim().max(80).optional(),
      contactId: z.number().int().positive().optional(),
      companyId: z.number().int().positive().optional(),
      limit: z.number().int().min(1).max(100).default(30),
    }),
    (ctx, a) => listDeals(ctx.db, a),
  ),

  tool(
    'crm_contracts_list',
    'CRM: liệt kê hợp đồng & các đợt thanh toán theo từ khoá (q), trạng thái hợp đồng (status) hoặc khách/công ty.',
    z.object({
      q: z.string().trim().max(120).optional(),
      status: z.enum(CRM_CONTRACT_STATUSES).optional(),
      contactId: z.number().int().positive().optional(),
      companyId: z.number().int().positive().optional(),
      limit: z.number().int().min(1).max(100).default(30),
    }),
    (ctx, a) => listContracts(ctx.db, a),
  ),

  tool(
    'crm_tasks_list',
    'CRM: danh sách công việc cần làm với khách hàng (lọc scope: open/overdue/today/upcoming/done/all, owner, contactId, dealId).',
    z.object({
      scope: z.enum(['open', 'overdue', 'today', 'upcoming', 'done', 'all']).default('open'),
      owner: z.string().trim().max(80).optional(),
      contactId: z.number().int().positive().optional(),
      dealId: z.number().int().positive().optional(),
      limit: z.number().int().min(1).max(100).default(30),
    }),
    (ctx, a) => listCrmTasks(ctx.db, a).slice(0, a.limit),
  ),

  // ─── Sản phẩm & Gói phần mềm (Subscriptions) ───
  tool(
    'products_list',
    'Sản phẩm & dịch vụ của doanh nghiệp (từ Kho kiến thức): slug, tên, loại, giá, trạng thái, tóm tắt, tags. Gọi trước khi báo giá hay tư vấn sản phẩm; xem chi tiết bằng product_get.',
    z.object({
      q: z.string().trim().max(120).optional().describe('Lọc theo tên, loại, tag hoặc tóm tắt'),
      status: z.string().trim().max(40).optional(),
    }),
    (ctx, a) => {
      const res = listProducts(ctx);
      const q = (a.q ?? '').toLowerCase();
      const items = res.products.filter(
        (p) =>
          (!a.status || p.trangThai === a.status) &&
          (!q || `${p.slug} ${p.ten} ${p.nhanLoai} ${p.moTaNgan ?? ''} ${p.tags.join(' ')}`.toLowerCase().includes(q)),
      );
      return { total: items.length, dir: res.dir, items };
    },
  ),

  tool(
    'product_get',
    'Đọc chi tiết đầy đủ một sản phẩm / dịch vụ theo slug (từ products_list): giá, các gói, nội dung bán hàng và danh sách tài liệu đính kèm.',
    z.object({ slug: z.string().trim().min(1).max(80) }),
    (ctx, a) => readProduct(ctx, a.slug) ?? { error: `Không thấy sản phẩm "${a.slug}".` },
  ),

  tool(
    'subscriptions_list',
    'Gói phần mềm & dịch vụ trả phí hằng tháng đang đăng ký (AI, SaaS, công cụ): tên dịch vụ, gói, chi phí USD/tháng, ngày gia hạn, đội/bot đang dùng, tổng chi tháng/năm và hạn mức dự phòng.',
    z.object({}),
    (ctx) => {
      const read = <T>(k: string, fallback: T): T => {
        const row = ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as { value: string } | undefined;
        try {
          return row ? (JSON.parse(row.value) as T) : fallback;
        } catch {
          return fallback;
        }
      };
      const subscriptions = read<Array<{ id: string; service: string; plan: string; monthlyUsd: number; renewsOn: string; usedBy: string[] }>>('subscriptions.list', []);
      const fallback = { allow: false, monthlyCapUsd: 20, askBeforeOver: true, ...read<Record<string, unknown>>('subscriptions.fallback', {}) };
      const monthlyUsd = Math.round(subscriptions.reduce((s, x) => s + (Number(x.monthlyUsd) || 0), 0) * 100) / 100;
      return { count: subscriptions.length, monthlyUsd, yearlyUsd: Math.round(monthlyUsd * 12 * 100) / 100, subscriptions, fallback };
    },
  ),

  // ─── Bán hàng đa kênh (Commerce) ───
  tool(
    'commerce_summary',
    'Bán hàng đa kênh (Shopee, TikTok Shop, Lazada, Website, Zalo, Facebook): tổng quan doanh thu, số đơn theo kênh & trạng thái, tỉ lệ hoàn/huỷ và số SKU sắp hết hàng.',
    z.object({}),
    (ctx) => comSummary(ctx.db),
  ),

  tool(
    'commerce_orders_list',
    'Bán hàng đa kênh: tìm kiếm / liệt kê đơn hàng theo mã đơn, tên khách, SĐT (q), kênh (channel), trạng thái (status), khoảng ngày from..to.',
    z.object({
      q: z.string().trim().max(120).optional(),
      channel: z.enum(COM_CHANNEL_IDS).optional(),
      status: z.enum(COM_ORDER_STATUSES).optional(),
      from: z.string().max(40).optional(),
      to: z.string().max(40).optional(),
      limit: z.number().int().min(1).max(100).default(25),
    }),
    (ctx, a) => listComOrders(ctx.db, a),
  ),

  tool(
    'commerce_order_get',
    'Bán hàng đa kênh: chi tiết một đơn hàng theo id nội bộ (từ commerce_orders_list): khách, địa chỉ, sản phẩm, phí ship, giảm giá, COD, trạng thái.',
    z.object({ id: z.number().int().positive() }),
    (ctx, a) => getComOrder(ctx.db, a.id),
  ),

  tool(
    'commerce_inventory',
    'Bán hàng đa kênh: tra cứu tồn kho theo mã SKU / tên / màu / size (q), chỉ xem hàng sắp hết (lowOnly: true), hoặc xem toàn bộ bảng tồn kho.',
    z.object({
      q: z.string().trim().max(100).optional(),
      lowOnly: z.boolean().default(false),
    }),
    (ctx, a) => {
      if (a.q) return { items: comStockLookup(ctx.db, a.q) };
      if (a.lowOnly) return { items: comLowStock(ctx.db) };
      return { inventory: comInventory(ctx.db), lowStockCount: comLowStock(ctx.db).length };
    },
  ),

  // ─── Chăm sóc khách hàng (Care / Zalo / Pancake / Agents) ───
  tool(
    'care_conversations_list',
    'Chăm sóc khách hàng (Zalo, Zalo OA, Facebook/Pancake): tìm kiếm / liệt kê hội thoại theo tên khách, SĐT, nội dung (q), trạng thái (reply/waiting/done) hoặc cần người thật (needsHuman). Trả về conversationId để gọi tiếp care_thread, pos_customer, pos_orders.',
    z.object({
      q: z.string().trim().max(120).optional(),
      status: z.enum(['reply', 'waiting', 'done']).optional(),
      needsHuman: z.boolean().optional(),
      limit: z.number().int().min(1).max(100).default(25),
    }),
    (ctx, a) => {
      const w: string[] = [];
      const args: unknown[] = [];
      if (a.status) { w.push('c.status = ?'); args.push(a.status); }
      if (a.needsHuman !== undefined) { w.push('c.needs_human = ?'); args.push(a.needsHuman ? 1 : 0); }
      if (a.q) {
        w.push('(t.name LIKE ? OR t.phone LIKE ? OR c.note LIKE ?)');
        args.push(`%${a.q}%`, `%${a.q}%`, `%${a.q}%`);
      }
      const rows = ctx.db
        .prepare(
          `SELECT c.id AS conversationId, c.status, c.ai_mode AS aiMode, c.unread, c.needs_human AS needsHuman,
                  c.escalated_reason AS escalatedReason, c.note, t.account_id AS accountId, t.kind, t.name,
                  t.phone, t.last_message_at AS lastMessageAt
           FROM care_conversations c
           JOIN zalo_threads t ON t.id = c.thread_id
           ${w.length ? `WHERE ${w.join(' AND ')}` : ''}
           ORDER BY c.needs_human DESC, c.unread DESC, COALESCE(t.last_message_at, c.created_at) DESC
           LIMIT ?`,
        )
        .all(...args, a.limit) as Array<Record<string, unknown>>;
      return rows.map((r) => ({ ...r, needsHuman: !!r.needsHuman }));
    },
  ),

  tool(
    'care_agents_list',
    'Chăm sóc khách hàng: danh sách Care Agents đang cấu hình (tên, trạng thái bật/tắt, page/kênh phụ trách, lỗi gần nhất) và bảng định tuyến kênh.',
    z.object({}),
    async (ctx) => ({ agents: await listAgents(ctx), routes: await listRoutes(ctx) }),
  ),

  // ─── Social Posts, Dream 100 & Thumbnails ───
  tool(
    'marketing_posts_list',
    'Social Marketing: danh sách bài viết / video đã đồng bộ từ các kênh (Facebook, YouTube, Instagram…) kèm số liệu đo mới nhất (views, reach, reactions, comments, shares). Lọc theo platform, channelId, từ khoá (q) hoặc số ngày gần đây (days).',
    z.object({
      platform: z.string().trim().max(40).optional(),
      channelId: z.string().trim().max(120).optional(),
      q: z.string().trim().max(120).optional(),
      days: z.number().int().min(1).max(365).optional(),
      limit: z.number().int().min(1).max(100).default(25),
    }),
    (ctx, a) => {
      const w: string[] = [];
      const args: unknown[] = [];
      if (a.platform) { w.push('p.platform = ?'); args.push(a.platform); }
      if (a.channelId) { w.push('p.channel_id = ?'); args.push(a.channelId); }
      if (a.q) { w.push('(p.text LIKE ? OR COALESCE(p.title, \'\') LIKE ?)'); args.push(`%${a.q}%`, `%${a.q}%`); }
      if (a.days) {
        const since = new Date(Date.now() - a.days * 86400_000).toISOString();
        w.push('p.sort_at >= ?');
        args.push(since);
      }
      const rows = ctx.db
        .prepare(
          `SELECT p.id, p.channel_id AS channelId, p.channel_name AS channelName, p.platform, p.status,
                  p.post_type AS postType, p.title, p.text, p.permalink, p.published_at AS publishedAt, p.scheduled_at AS scheduledAt,
                  m.views, m.reach, m.reactions, m.comments, m.shares, m.captured_at AS metricsAt
           FROM mkt_posts p
           LEFT JOIN mkt_post_metrics m ON m.post_id = p.id
             AND m.captured_at = (SELECT MAX(m2.captured_at) FROM mkt_post_metrics m2 WHERE m2.post_id = p.id)
           ${w.length ? `WHERE ${w.join(' AND ')}` : ''}
           ORDER BY p.sort_at DESC
           LIMIT ?`,
        )
        .all(...args, a.limit) as Array<{ text: string; [k: string]: unknown }>;
      return rows.map((r) => ({ ...r, text: clip(r.text, 400) }));
    },
  ),

  tool(
    'dream_channels_list',
    'Dream 100: danh sách kênh đối thủ / kênh tham khảo đang theo dõi (nền tảng, handle, tên, followers, median views, nhóm, lần quét cuối).',
    z.object({
      platform: z.string().trim().max(40).optional(),
      q: z.string().trim().max(120).optional(),
      limit: z.number().int().min(1).max(100).default(40),
    }),
    (ctx, a) => {
      const w = ['hidden = 0'];
      const args: unknown[] = [];
      if (a.platform) { w.push('platform = ?'); args.push(a.platform); }
      if (a.q) { w.push('(name LIKE ? OR handle LIKE ? OR COALESCE(grp, \'\') LIKE ?)'); args.push(`%${a.q}%`, `%${a.q}%`, `%${a.q}%`); }
      return ctx.db
        .prepare(
          `SELECT id, platform, handle, name, url, enabled, followers, median_views AS medianViews, grp, last_scan_at AS lastScanAt
           FROM dream_channels WHERE ${w.join(' AND ')}
           ORDER BY COALESCE(followers, 0) DESC, name COLLATE NOCASE LIMIT ?`,
        )
        .all(...args, a.limit);
    },
  ),

  tool(
    'dream_videos_list',
    'Dream 100: danh sách video nổi bật (outliers) của các kênh mẫu, sắp xếp theo tỉ lệ vượt trội (ratio) hoặc lượt xem. Lọc theo channelId, từ khoá tiêu đề (q), minRatio.',
    z.object({
      channelId: z.string().trim().max(120).optional(),
      q: z.string().trim().max(120).optional(),
      minRatio: z.number().min(0).optional(),
      limit: z.number().int().min(1).max(100).default(25),
    }),
    (ctx, a) => {
      const w: string[] = [];
      const args: unknown[] = [];
      if (a.channelId) { w.push('v.channel_id = ?'); args.push(a.channelId); }
      if (a.q) { w.push('v.title LIKE ?'); args.push(`%${a.q}%`); }
      if (a.minRatio !== undefined) { w.push('v.ratio >= ?'); args.push(a.minRatio); }
      return ctx.db
        .prepare(
          `SELECT v.id, v.channel_id AS channelId, c.name AS channelName, COALESCE(v.platform, c.platform) AS platform,
                  v.title, v.url, v.views, v.likes, v.comments, v.shares, v.ratio, v.median, v.duration_s AS durationS, v.posted_at AS postedAt
           FROM dream_videos v
           LEFT JOIN dream_channels c ON c.id = v.channel_id
           ${w.length ? `WHERE ${w.join(' AND ')}` : ''}
           ORDER BY COALESCE(v.ratio, 0) DESC, COALESCE(v.views, 0) DESC
           LIMIT ?`,
        )
        .all(...args, a.limit);
    },
  ),

  tool(
    'dream_scripts_list',
    'Dream 100: danh sách kịch bản đã soạn / clone trong Dream 100 (tiêu đề, bước hiện tại, chủ đề, hook đã chọn, trích đoạn nội dung).',
    z.object({
      q: z.string().trim().max(120).optional(),
      limit: z.number().int().min(1).max(50).default(20),
    }),
    (ctx, a) => {
      const w = a.q ? 'WHERE title LIKE ? OR topic LIKE ? OR chosen_hook LIKE ?' : '';
      const args = a.q ? [`%${a.q}%`, `%${a.q}%`, `%${a.q}%`, a.limit] : [a.limit];
      const rows = ctx.db
        .prepare(`SELECT id, idea_id AS ideaId, title, step, topic, chosen_hook AS chosenHook, body, updated_at AS updatedAt FROM dream_scripts ${w} ORDER BY updated_at DESC LIMIT ?`)
        .all(...args) as Array<{ body: string; [k: string]: unknown }>;
      return rows.map((r) => ({ ...r, body: clip(r.body, 500) }));
    },
  ),

  tool(
    'thumbnail_jobs_list',
    'AI Thumbnail Studio: danh sách tác vụ tạo thumbnail gần đây (id, tiêu đề, trạng thái, số ảnh đã tạo, thời gian cập nhật).',
    z.object({ limit: z.number().int().min(1).max(60).default(20) }),
    (ctx, a) =>
      listThumbnailJobs(ctx, a.limit).map((j) => ({
        id: j.id,
        sourceTitle: j.sourceTitle,
        prompt: clip(j.prompt, 200),
        aspect: j.aspect,
        status: j.status,
        images: j.images.length,
        updatedAt: j.updatedAt,
      })),
  ),

  // ─── Kho kiến thức (duyệt thư mục & cây tài liệu) ───
  tool(
    'kien_thuc_muc_luc',
    'Kho kiến thức (Brains): liệt kê tất cả thư mục Brain trên máy và cây thư mục/ghi chú bên trong (truyền folderId để xem cây của một thư mục cụ thể, mặc định depth 2). Dùng khi cần biết kho tài liệu có những mục nào trước khi gọi kien_thuc_doc.',
    z.object({
      folderId: z.string().trim().max(80).optional(),
      depth: z.number().int().min(1).max(4).default(2),
    }),
    (ctx, a) => {
      const folders = loadFolders(ctx);
      if (a.folderId) {
        const f = folders.find((x) => x.id === a.folderId);
        if (!f) return { error: `Không thấy thư mục Brain "${a.folderId}".`, folders: folders.map((x) => ({ id: x.id, name: x.name })) };
        return { folder: { id: f.id, name: f.name, absPath: f.absPath }, tree: brainTree(ctx, f.id, a.depth) };
      }
      return {
        folders: folders.map((f) => ({
          id: f.id,
          name: f.name,
          absPath: f.absPath,
          topLevel: brainTree(ctx, f.id, 1).map((n) => ({ name: n.name, path: n.path, type: n.type })),
        })),
      };
    },
  ),
];
