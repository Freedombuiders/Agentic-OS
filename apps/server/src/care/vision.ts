// Đọc ảnh khách gửi bằng Claude để bot hiểu được ảnh: bot GenBot (Bot API chỉ nhận chữ) và agent ngoài đều nhận
// phần đọc được dưới dạng chữ. Mỗi tin ảnh đọc một lần, lưu ở care_image_notes. Không có ANTHROPIC_API_KEY,
// ảnh lỗi hay quá lớn thì bỏ qua: bot cư xử như trước (ảnh không đọc được thì chuyển người).
import Anthropic from '@anthropic-ai/sdk';
import type { ServerContext } from '../context.js';

/** Mô hình đọc ảnh, đổi bằng CARE_VISION_MODEL. */
export const visionModel = () => process.env.CARE_VISION_MODEL?.trim() || 'claude-opus-5-5';
/** Tối đa mấy ảnh đọc trong một lượt (ảnh mới nhất trước). */
const MAX_PER_TURN = 4;
/** Ảnh lớn hơn thì bỏ (API nhận tới 5 MB mỗi ảnh). */
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

const PROMPT = `Đây là ảnh khách nhắn cho shop (chăm sóc khách qua Messenger/Zalo). Mô tả ảnh bằng tiếng Việt, ngắn gọn, để nhân viên CSKH không xem được ảnh vẫn hiểu.
- Ảnh chuyển khoản / bill ngân hàng: ghi rõ số tiền, ngân hàng và tên/số tài khoản người nhận, nội dung chuyển khoản, thời gian, trạng thái (thành công hay không). Chép đúng chữ số trên ảnh, không làm tròn.
- Ảnh sản phẩm, ảnh chụp màn hình bài đăng/tin nhắn: mô tả món hàng (loại, màu, hoạ tiết, chữ/giá/size ghi trên ảnh), chép chữ quan trọng.
- Ảnh khác (bé mặc thử, hàng lỗi, địa chỉ…): mô tả điều khách muốn cho shop thấy.
Không đoán điều không thấy trên ảnh. Chỉ trả lời phần mô tả bằng chữ thường (không in đậm, không markdown), tối đa 5 dòng, không mở đầu, không chào.`;

let client: Anthropic | null = null;
function anthropic(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return null;
  client ??= new Anthropic();
  return client;
}

/** Bật đọc ảnh chưa (có key). */
export const visionEnabled = () => !!process.env.ANTHROPIC_API_KEY?.trim();

type Fetcher = (url: string) => Promise<{ data: Buffer; type: string } | null>;

async function fetchImage(url: string): Promise<{ data: Buffer; type: string } | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Tải ảnh lỗi HTTP ${res.status}`);
  const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > MAX_BYTES) throw new Error(`Ảnh quá lớn (${Math.round(data.length / 1024)} KB)`);
  return { data, type: TYPES.has(type) ? type : sniff(data) };
}

/** Nhận dạng kiểu ảnh theo byte đầu khi máy chủ trả content-type lạ. */
function sniff(b: Buffer): string {
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49) return 'image/gif';
  if (b.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return 'image/jpeg';
}

/** Đọc một ảnh bằng Claude. Ném lỗi nếu không đọc được. */
export async function describeImage(url: string, deps: { fetch?: Fetcher; client?: Pick<Anthropic, 'beta'> } = {}): Promise<{ text: string; model: string }> {
  const c = deps.client ?? anthropic();
  if (!c) throw new Error('Chưa có ANTHROPIC_API_KEY.');
  const img = await (deps.fetch ?? fetchImage)(url);
  if (!img) throw new Error('Không tải được ảnh.');
  const model = visionModel();
  const res = await c.beta.messages.create({
    model,
    max_tokens: 2000,
    output_config: { effort: 'low' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: img.type as 'image/jpeg', data: img.data.toString('base64') } },
        { type: 'text', text: PROMPT },
      ],
    }],
  });
  if (res.stop_reason === 'refusal') throw new Error('Mô hình từ chối đọc ảnh này.');
  const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
  if (!text) throw new Error('Mô hình không trả mô tả.');
  return { text: text.replace(/\*\*|__|^#+\s*/gm, '').slice(0, 1200), model: res.model };
}

/** Ảnh của một tin (media_json: {url} hoặc [{url}]). */
export function imageUrlOf(kind: string, mediaJson: string | null): string | null {
  if (!mediaJson || !/^(image|photo)/i.test(kind)) return null;
  try {
    const x = JSON.parse(mediaJson);
    const first = Array.isArray(x) ? x[0] : x;
    const url = first?.url ?? first?.thumb ?? null;
    return typeof url === 'string' && /^https?:\/\//.test(url) ? url : null;
  } catch {
    return null;
  }
}

/** Phần đã đọc của các tin (chỉ tin đọc được). */
export async function imageNotes(ctx: ServerContext, messageIds: number[]): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  if (!messageIds.length) return out;
  const rows = (await ctx.db.prepare(`SELECT message_id, text FROM care_image_notes WHERE text<>'' AND message_id IN (${messageIds.map(() => '?').join(',')})`).all(...messageIds)) as { message_id: number; text: string }[];
  for (const r of rows) out.set(Number(r.message_id), r.text);
  return out;
}

/**
 * Đọc các ảnh khách gửi còn chưa đọc (mới nhất trước, tối đa MAX_PER_TURN), lưu lại, rồi trả phần đã đọc của mọi tin.
 * Không bao giờ ném lỗi: ảnh lỗi ghi vào care_image_notes.error và không đọc lại.
 */
export async function ensureImageNotes(
  ctx: ServerContext,
  messageIds: number[],
  deps: { fetch?: Fetcher; client?: Pick<Anthropic, 'beta'> } = {},
): Promise<Map<number, string>> {
  if (!messageIds.length) return new Map();
  if (deps.client || visionEnabled()) {
    try {
      const marks = messageIds.map(() => '?').join(',');
      const todo = (await ctx.db.prepare(
        `SELECT m.id, m.kind, m.media_json FROM zalo_messages m
         WHERE m.id IN (${marks}) AND m.sender='customer' AND m.media_json IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM care_image_notes n WHERE n.message_id=m.id)
         ORDER BY m.id DESC`,
      ).all(...messageIds)) as { id: number; kind: string; media_json: string | null }[];
      const jobs = todo.map((m) => ({ id: Number(m.id), url: imageUrlOf(m.kind, m.media_json) })).filter((j): j is { id: number; url: string } => !!j.url).slice(0, MAX_PER_TURN);
      await Promise.all(jobs.map(async (j) => {
        let text = '';
        let model = '';
        let error: string | null = null;
        try { ({ text, model } = await describeImage(j.url, deps)); } catch (e) { error = (e instanceof Error ? e.message : String(e)).slice(0, 300); }
        await ctx.db.prepare('INSERT INTO care_image_notes (message_id, text, model, error) VALUES (?,?,?,?) ON CONFLICT(message_id) DO NOTHING').run(j.id, text, model, error);
      }));
    } catch (e) {
      console.warn('[care/vision] đọc ảnh lỗi:', e instanceof Error ? e.message : e);
    }
  }
  return imageNotes(ctx, messageIds);
}
