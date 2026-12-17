// Công cụ MCP cho agent chăm sóc khách: đọc hội thoại, tra khách, đơn và sản phẩm Pancake POS.
// Hai nơi dùng: MCP "aios" của chủ (GenBot, thấy mọi hội thoại) và MCP riêng /api/hooks/agent/mcp cho agent ngoài
// (Vercel AI SDK…), chỉ thấy hội thoại của page giao cho agent đó. Tool khách/đơn nhận conversationId chứ không nhận
// số điện thoại: AIOS tự tìm khách của hội thoại, nên khách không thể nhờ bot đọc đơn của người khác.
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import type { ToolSet } from '../mcp/protocol.js';
import { posCustomer, posOrder, posOrders, posPaymentCheck, posProducts } from '../pos/service.js';
import { agentCanAccess, type AgentTarget } from './agents.js';
import { agentThread } from './agent-thread.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, args: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

const Conv = z.number().int().positive().describe('Mã hội thoại AIOS (conversation.id trong webhook, hoặc "Mã hội thoại" trong lời giao việc).');

/** agent = null: không giới hạn (GenBot của chủ). */
export function careTools(agent: AgentTarget | null): Tool[] {
  const guard = async (ctx: ServerContext, conversationId: number) => {
    if (!agent) return;
    const r = (await ctx.db.prepare('SELECT t.account_id FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE c.id=?').get(conversationId)) as { account_id: string } | undefined;
    if (!r || !(await agentCanAccess(ctx, agent, r.account_id))) throw new Error('Không tìm thấy hội thoại (hoặc page này không giao cho agent).');
  };
  return [
    tool('care_thread',
      'Chăm sóc khách: đọc một hội thoại Pancake hoặc Zalo (khách, thẻ, người phụ trách, các tin gần nhất cũ → mới). Gọi khi cần xem lại ngữ cảnh trước khi trả lời.',
      z.object({ conversationId: Conv, limit: z.number().int().min(1).max(100).default(30) }),
      async (ctx, a) => { await guard(ctx, a.conversationId); return (await agentThread(ctx, a.conversationId, a.limit)) ?? { error: 'Không tìm thấy hội thoại.' }; }),
    tool('pos_customer',
      'Pancake POS: hồ sơ khách của hội thoại (tên, SĐT, số đơn, tổng đã mua, thẻ). Tìm theo SĐT lưu ở hội thoại hoặc số khách đã gõ; chưa có số thì trả found:false và lý do (nên hỏi khách SĐT).',
      z.object({ conversationId: Conv }),
      async (ctx, a) => { await guard(ctx, a.conversationId); return posCustomer(ctx, a.conversationId); }),
    tool('pos_orders',
      'Pancake POS: các đơn gần nhất của khách trong hội thoại (mã đơn, trạng thái, tổng tiền, tiền thu hộ, sản phẩm, người nhận, mã vận đơn). Gọi khi khách hỏi đơn tới đâu, đã giao chưa, đặt gì.',
      z.object({ conversationId: Conv, limit: z.number().int().min(1).max(20).default(5) }),
      async (ctx, a) => { await guard(ctx, a.conversationId); return posOrders(ctx, a.conversationId, a.limit); }),
    tool('pos_order',
      'Pancake POS: chi tiết một đơn (id lấy từ pos_orders). Chỉ trả đơn thuộc khách của hội thoại.',
      z.object({ conversationId: Conv, orderId: z.string().trim().min(1).max(40) }),
      async (ctx, a) => { await guard(ctx, a.conversationId); return posOrder(ctx, a.conversationId, a.orderId); }),
    tool('pos_payment',
      'Pancake POS: khách báo đã chuyển khoản/cọc thì tra xem tiền đã được ghi vào đơn chưa (verdict: recorded/partial/not_recorded/no_order/bank_received, summary, các đơn gần nhất với tiền trả trước). amount = số tiền trên bill (đồng). Chỉ recorded hoặc bank_received mới được nói với khách là đã nhận tiền.',
      z.object({ conversationId: Conv, amount: z.number().int().positive().max(1_000_000_000).optional() }),
      async (ctx, a) => { await guard(ctx, a.conversationId); return posPaymentCheck(ctx, a.conversationId, a.amount ?? null); }),
    tool('pos_products',
      'Pancake POS: tìm sản phẩm của shop theo tên/mã (giá bán, thuộc tính biến thể, tồn kho, ảnh). Gọi trước khi báo giá hay báo còn hàng; không đoán giá.',
      z.object({ conversationId: Conv, q: z.string().trim().min(1).max(100), limit: z.number().int().min(1).max(30).default(10) }),
      async (ctx, a) => { await guard(ctx, a.conversationId); return posProducts(ctx, a.conversationId, a.q, a.limit); }),
  ];
}

export const CARE_INSTRUCTIONS = [
  'MCP "aios-care": công cụ chăm sóc khách của AIOS cho một agent trả lời tin nhắn.',
  'Mọi công cụ nhận conversationId (mã hội thoại AIOS). Tra đơn: pos_orders; khách báo đã chuyển khoản: pos_payment; giá và tồn: pos_products; hồ sơ khách: pos_customer.',
  'Không bịa giá, tồn kho hay trạng thái đơn: không tra được thì nói sẽ kiểm tra lại, hoặc chuyển người thật.',
  'Trả lời khách, gắn thẻ, chuyển ca qua REST /api/hooks/agent/* (xem docs/CARE-AGENT-API.md).',
].join('\n');

export const careToolSet = (agent: AgentTarget | null): ToolSet => ({ name: 'aios-care', tools: careTools(agent), instructions: CARE_INSTRUCTIONS, hub: false });
