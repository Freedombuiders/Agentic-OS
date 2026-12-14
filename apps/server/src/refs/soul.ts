// Chèn khối "@ tham chiếu" vào SOUL một bot GenBot (vd clone-video), để luật mặc định trong SOUL (như "nhân vật Tony
// suốt video") không thắng thứ chủ @. AIOS chỉ thay đúng khối aios:begin/end refs; phần chủ viết giữ nguyên.
import { genbotAuthHeaders } from '../genbot/device.js';
import { detectGenbotUi } from '../genbot/ui.js';

export const REFS_SOUL_VERSION = 1;
export const REFS_BEGIN = '<!-- aios:begin refs -->';
export const REFS_END = '<!-- aios:end refs -->';

export const REFS_SOUL_BLOCK = `${REFS_BEGIN}
<!-- aios-refs-version: ${REFS_SOUL_VERSION} -->
## Chủ gọi thứ đã lưu bằng @ (nhân vật, bối cảnh, …)

Tin nhắn có @ (vd "@bella-a", "@[Thiều Vân Anh]", "@boi-canh/cop-xe-suv") là anh Hoàng chọn sẵn thứ đã lưu trong AIOS cho việc này.
1. Gọi \`mcp__aios__ref_resolve\` với nguyên tin nhắn TRƯỚC khi lên kế hoạch.
2. Thứ được @ THẮNG mọi mặc định trong SOUL và skill: @ nhân vật nào thì video dùng đúng (các) nhân vật đó thay cho nhân vật
   mặc định (kể cả "nhân vật Tony hiện suốt video" và asset:Tony Hoang); @ hai nhân vật thì cả hai cùng xuất hiện theo vai trong
   video mẫu. Không có @ nhân vật thì giữ mặc định như cũ.
3. Làm theo \`howTo\` của từng thứ: nhân vật thì mỗi cảnh gọi \`mcp__aios__cast_refs\` lấy ảnh tham chiếu đã duyệt + refsLine
   (không tả lại khuôn mặt), giọng theo voiceBlock của nhân vật; chấm ảnh/khung đầu bằng \`mcp__aios__cast_judge\`.
4. @ nằm trong \`unresolved\` thì hỏi lại anh (đưa candidates), không tự đoán. Anh nói tên mà không có @ thì tra \`mcp__aios__ref_search\`.
${REFS_END}`;

/** Thay (hoặc thêm vào cuối) khối refs, giữ nguyên phần còn lại. */
export function applyRefsBlock(soul: string): string {
  const s = soul.indexOf(REFS_BEGIN);
  const e = soul.indexOf(REFS_END);
  if (s >= 0 && e > s) return soul.slice(0, s) + REFS_SOUL_BLOCK + soul.slice(e + REFS_END.length);
  return `${soul.replace(/\s+$/, '')}\n\n${REFS_SOUL_BLOCK}\n`;
}

export const refsBlockIsCurrent = (soul: string) => soul.includes(REFS_BEGIN) && soul.includes(`aios-refs-version: ${REFS_SOUL_VERSION} `);

export class RefsSoulError extends Error {
  constructor(message: string, readonly status: 404 | 502 | 503) { super(message); }
}

/** Chèn/cập nhật khối refs vào SOUL bot GenBot. Trả changed=false nếu đã đúng phiên bản. */
export async function ensureRefsSoul(botId: string, deps: { fetch?: typeof fetch; ui?: string | null } = {}): Promise<{ changed: boolean }> {
  const f = deps.fetch ?? fetch;
  const ui = (deps.ui !== undefined ? deps.ui : await detectGenbotUi())?.replace(/\/+$/, '');
  if (!ui) throw new RefsSoulError('Chưa thấy GenBot đang chạy.', 503);
  const url = `${ui}/api/bots/${encodeURIComponent(botId)}`;
  const res = await f(`${url}/soul`, { headers: genbotAuthHeaders(), signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res) throw new RefsSoulError('Chưa thấy GenBot đang chạy.', 503);
  if (res.status === 404) throw new RefsSoulError('GenBot không có bot này.', 404);
  const data = (await res.json().catch(() => null)) as { soul?: unknown } | null;
  if (!res.ok || typeof data?.soul !== 'string') throw new RefsSoulError(`GenBot trả lỗi ${res.status} khi đọc SOUL.`, 502);
  if (refsBlockIsCurrent(data.soul)) return { changed: false };
  const put = await f(url, { method: 'PATCH', headers: genbotAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ soul: applyRefsBlock(data.soul) }), signal: AbortSignal.timeout(10_000) });
  if (!put.ok) throw new RefsSoulError(`GenBot không ghi được SOUL (${put.status}).`, 502);
  return { changed: true };
}
