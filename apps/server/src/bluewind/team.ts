// Đội bot Bluewind: đọc tình trạng (GenBot + bảng bots + agent_tasks) và giao việc cho từng vai.
import { BW_BOT_NAME, BW_ROLES, BW_ROLE_LABEL, BW_SECTION, type AgentTask, type BwAsk, type BwRole, type BwTeamMember, type BwTeamStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { dispatchAgentTask, type AgentTaskDeps } from '../agent-tasks/service.js';
import type { BotRow } from '../bots/service.js';
import { call, fetchBots, GenbotLinkError, resolveUi, type GenbotDeps } from '../genbot/bots.js';
import { BwError } from './errors.js';
import { BW_ROSTER } from './roster.js';
import { getProduct, getVideo } from './service.js';

export type BwTeamDeps = GenbotDeps & AgentTaskDeps;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const ok = (s: number) => s >= 200 && s < 300;

export interface StatusExtra {
  /** Vấn đề phát sinh lúc dựng đội (ưu tiên hơn vấn đề suy từ tình trạng). */
  problems?: Partial<Record<BwRole, string>>;
  error?: string | null;
}

const botRow = (ctx: ServerContext, role: BwRole): BotRow | undefined =>
  ctx.db.prepare('SELECT * FROM bots WHERE lower(name) = ? ORDER BY (key_cipher IS NULL), created_at, rowid').get(BW_BOT_NAME[role].toLowerCase()) as BotRow | undefined;

function lastTask(ctx: ServerContext, role: BwRole): BwTeamMember['lastTask'] {
  const t = ctx.db
    .prepare("SELECT id, status, note, created_at FROM agent_tasks WHERE kind = 'bluewind' AND (subject_id = ? OR subject_id LIKE ?) ORDER BY created_at DESC, rowid DESC LIMIT 1")
    .get(`bw:${role}`, `bw:${role}:%`) as { id: string; status: string; note: string; created_at: string } | undefined;
  return t ? { id: t.id, status: t.status, note: t.note, createdAt: t.created_at } : null;
}

/** Tình trạng đội. GenBot tắt thì genbotUp:false, không ném lỗi. */
export async function getTeamStatus(ctx: ServerContext, deps: BwTeamDeps = {}, extra: StatusExtra = {}): Promise<BwTeamStatus> {
  let ui: string | null = null;
  let bots: Awaited<ReturnType<typeof fetchBots>> = [];
  let sections: string[] = [];
  let contextSet = false;
  let error: string | null = extra.error ?? null;
  let genbotUp = false;
  try {
    const base = await resolveUi(deps);
    bots = await fetchBots(deps, base);
    ui = base;
    genbotUp = true;
  } catch (e) {
    if (!(e instanceof GenbotLinkError)) throw e;
    error = error ?? e.message;
  }
  if (genbotUp && ui) {
    try {
      const s = await call(deps, `${ui}/api/sidebar-sections`);
      if (ok(s.status) && isObj(s.data) && Array.isArray(s.data.sections)) sections = s.data.sections.filter((x): x is string => typeof x === 'string');
      const c = await call(deps, `${ui}/api/section-context?section=${encodeURIComponent(BW_SECTION)}`);
      contextSet = ok(c.status) && isObj(c.data) && typeof c.data.text === 'string' && c.data.text.trim().length > 0;
    } catch {
      /* giữ giá trị mặc định: coi như chưa có department/bối cảnh */
    }
  }

  const members: BwTeamMember[] = [];
  for (const role of BW_ROLES) {
    const name = BW_BOT_NAME[role];
    const row = botRow(ctx, role);
    const gb = bots.find((b) => b.name.toLowerCase() === name.toLowerCase());
    const linked = !!row?.key_cipher;
    let acts: boolean | null = null;
    if (genbotUp && ui && gb) {
      try {
        const r = await call(deps, `${ui}/api/bots/${encodeURIComponent(gb.id)}/bot-api`);
        if (ok(r.status) && isObj(r.data) && typeof r.data.actsAsOwner === 'boolean') acts = r.data.actsAsOwner;
      } catch {
        /* giữ null */
      }
    }
    const inSection = !!gb && gb.section === BW_SECTION;
    let problem: string | null = extra.problems?.[role] ?? null;
    if (!problem) {
      if (!genbotUp) problem = 'GenBot chưa chạy nên chưa kiểm được bot này.';
      else if (!gb) problem = 'Chưa có bot này bên GenBot. Bấm "Tạo đội bot".';
      else if (!linked) problem = 'Bot chưa liên kết với AIOS (chưa có khoá Bot API). Bấm "Tạo đội bot".';
      else if (row?.paused) problem = `Bot "${row.name}" đang tạm dừng.`;
      else if (!inSection) problem = `Bot chưa nằm trong department "${BW_SECTION}".`;
      else if (acts === false) problem = 'Chưa bật "Acts as me" cho bot (bot không gọi được MCP aios).';
    }
    members.push({
      role, label: BW_ROLE_LABEL[role], botName: name, duty: BW_ROSTER[role].duty,
      genbotBotId: gb?.id ?? null, botId: linked ? row!.id : null, inSection, actsAsOwner: acts, problem, lastTask: lastTask(ctx, role),
    });
  }
  const sectionExists = sections.includes(BW_SECTION) || (genbotUp && members.some((m) => m.inSection));
  const ready = genbotUp && sectionExists && contextSet && members.every((m) => !m.problem && m.botId !== null);
  return { section: BW_SECTION, genbotUp, sectionExists, contextSet, members, ready, error };
}

/** Việc mặc định của từng vai khi anh Hoàng giao mà không ghi chú. */
function defaultTask(role: BwRole): string {
  switch (role) {
    case 'truong-phong':
      return 'Lập kế hoạch nội dung tuần cho Bluewind: ma trận concept x trụ x màu, số video vừa sức, bot phụ trách từng dòng; nêu việc cần anh Hoàng quyết trước.';
    case 'kich-ban':
      return 'Viết kịch bản 5 cảnh cho video đang chờ kịch bản (theo concept và brief), kiểm luật bằng bluewind_lint, lưu bằng bluewind_script_save rồi trình anh Hoàng duyệt.';
    case 'video-flow':
      return 'Kiểm video đã có kịch bản được duyệt; báo ước credit và xin anh Hoàng đồng ý, rồi tạo clip từng cảnh bằng Flow theo skill bluewind-video.';
    case 'dung-qc':
      return 'Kiểm video đã đủ clip: ghép final (cắt 9,5 giây, nối), QC 3 lớp trên file final và báo kết quả.';
    case 'facebook':
      return 'Soạn bài Facebook, Reels, Instagram cho video final đã QC đạt, trình anh Hoàng duyệt trước khi đăng hay lên lịch.';
    case 'cskh':
      return 'Rà inbox và comment Page chưa trả lời: tự trả lời câu hỏi giá, size, màu, đổi size theo khoá sản phẩm; mọi thứ khác báo anh Hoàng kèm mã hội thoại.';
    case 'ads':
      return 'Báo cáo quảng cáo hôm nay bằng ads_overview: quảng cáo mỏi hoặc đốt tiền, tối đa 3 đề xuất qua ads_propose, video thắng nên làm tiếp.';
    case 'shopee':
      return 'Soạn bản nháp Shopee cho sản phẩm đang bán: tiêu đề, mô tả, bullet, 3 câu trả lời đánh giá mẫu. Nhắc rõ chưa có API Shopee, người dán.';
  }
}

export function buildAskMessage(role: BwRole, ask: Pick<BwAsk, 'note' | 'videoId' | 'productId'>): string {
  const lines = [
    `Bạn là bot "${BW_ROLE_LABEL[role]}" (${BW_BOT_NAME[role]}) của phòng Bluewind trong Founder Agentic OS.`,
    '',
    `VIỆC CẦN LÀM: ${ask.note || defaultTask(role)}`,
  ];
  if (ask.videoId) lines.push(`Video: ${ask.videoId} (đọc lại bằng bluewind_video_get, không tin lời kể).`);
  if (ask.productId) lines.push(`Sản phẩm: ${ask.productId} (đọc lại bằng bluewind_product_get).`);
  lines.push(
    '',
    'CÁCH LÀM:',
    '1. Gọi công cụ MCP bluewind_guide TRƯỚC TIÊN để lấy luật thương hiệu, concept, trụ nội dung, danh sách sản phẩm và đường dẫn skill.',
    '2. Giá, size, chính sách chỉ lấy từ bluewind_product_get. Sản phẩm draft hoặc còn conflicts chưa resolved: nêu với anh Hoàng và xin xác nhận trước.',
    '3. Việc tốn tiền hoặc ra công chúng (tạo clip Flow, đăng bài, chạy quảng cáo, gửi tin hàng loạt) CHỈ khi anh Hoàng đồng ý rõ cho đúng việc đó.',
    '4. Cuối cùng trả lời ngắn gọn bằng tiếng Việt, kết luận trước: đã làm gì, mã video/sản phẩm, đường dẫn thật, việc cần anh Hoàng quyết.',
  );
  return lines.join('\n');
}

/** Giao việc cho bot của một vai. 409 khi bot vai đó chưa liên kết. */
export async function askRole(ctx: ServerContext, ask: BwAsk, deps: BwTeamDeps = {}): Promise<AgentTask> {
  const row = botRow(ctx, ask.role);
  if (!row?.key_cipher) {
    throw new BwError(`Bot "${BW_BOT_NAME[ask.role]}" (vai ${BW_ROLE_LABEL[ask.role]}) chưa liên kết với AIOS. Bấm "Tạo đội bot" ở phòng Bluewind.`, 409);
  }
  if (ask.videoId) getVideo(ctx, ask.videoId);
  if (ask.productId) getProduct(ctx, ask.productId);
  const subjectId = ask.videoId ? `bw:${ask.role}:${ask.videoId}` : `bw:${ask.role}`;
  const note = ask.note || defaultTask(ask.role);
  return dispatchAgentTask(ctx, { kind: 'bluewind', subjectId, botId: row.id, note: note.slice(0, 500), message: buildAskMessage(ask.role, ask) }, deps);
}
