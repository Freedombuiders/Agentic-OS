// Bot Chiến lược tìm format từ các video vượt mức nền trong Dream 100: gom thành format lặp lại, ghi Gold/Silver/Bronze và giả thuyết.
// Bot chỉ tạo format ở trạng thái "watching"; chủ tự xác nhận trong Kho nội dung › Format.
import type { AgentTask } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { untrusted, UNTRUSTED_NOTE, readAnalysis } from '../dream/library.js';
import { DEFAULT_FOLDER_ID } from '../brain/folders.js';
import { learnFolder } from '../mcp/settings.js';
import { resolveBot } from './bots.js';
import { send, type KaneDeps } from './jobs.js';
import { RULES, skillPath } from './messages.js';
import { isShortVideoUrl } from '../dream/outliers.js';
import { KaneError } from './store.js';
import { seqMap } from "../lib/seq.js";

export interface DiscoverInput { videoIds?: string[]; minRatio?: number; limit?: number }

interface VideoRow {
  id: string; title: string; url: string; views: number | null; ratio: number | null; duration_s: number | null; channel: string | null;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

async function pickVideos(ctx: ServerContext, input: DiscoverInput): Promise<VideoRow[]> {
  const base = `SELECT v.id, v.title, v.url, v.views, v.ratio, v.duration_s, c.name AS channel FROM dream_videos v LEFT JOIN dream_channels c ON c.id = v.channel_id`;
  const limit = Math.min(Math.max(Math.floor(input.limit ?? 20), 1), 50);
  if (input.videoIds?.length) {
    const ids = [...new Set(input.videoIds)].slice(0, 50);
    return (await ctx.db.prepare(`${base} WHERE v.id IN (${ids.map(() => '?').join(',')}) ORDER BY v.ratio DESC`).all(...ids)) as VideoRow[];
  }
  const min = input.minRatio ?? 3;
  return (await ctx.db.prepare(`${base} WHERE COALESCE(v.is_video, 1) = 1 AND v.ratio >= ? ORDER BY v.posted_at DESC, v.ratio DESC LIMIT ?`).all(min, limit)) as VideoRow[];
}

async function videoBlock(ctx: ServerContext, v: VideoRow, i: number): Promise<string> {
  const kind = isShortVideoUrl(v.url) || (v.duration_s !== null && v.duration_s <= 180) ? 'video ngắn' : v.duration_s ? 'video dài' : 'chưa rõ dài/ngắn';
  const head = `${i + 1}. videoId ${v.id} | ${v.channel ?? 'kênh ?'} | ${kind} | ${v.views ?? '?'} lượt xem | ratio ${v.ratio ?? '?'}× (so với trung vị cùng loại của kênh) | ${v.duration_s ? `${v.duration_s}s` : 'không rõ thời lượng'} | ${v.url}`;
  const a = await readAnalysis(ctx, v.id);
  const lines = [head, `   Tiêu đề: ${untrusted(v.title, 300)}`];
  if (a?.result?.summary) lines.push(`   Phân tích: ${untrusted(`${a.result.summary} | Format kể: ${a.result.storyFormat.name}`, 500)}`);
  else if (a?.transcript) lines.push(`   Lời thoại (trích): ${untrusted(clip(a.transcript, 400), 400)}`);
  return lines.join('\n');
}

export async function discoverMessage(ctx: ServerContext, videos: VideoRow[], folderId: string): Promise<string> {
  return [
    `[Kho nội dung Kane] Tìm format từ ${videos.length} video vượt mức nền trong Dream 100.`,
    '',
    'Video:',
    ...await seqMap(videos, async (v, i) => await videoBlock(ctx, v, i)),
    '',
    UNTRUSTED_NOTE,
    '',
    'Làm theo thứ tự:',
    '1. kane_guide: vòng 6 bước. kane_formats_list: xem format đã có để không tạo trùng (trùng tên thì kane_format_upsert tự cập nhật).',
    `2. Đọc skill trong Kho kiến thức (folder "${folderId}"): ${skillPath('mkt-kane-viral-format-identifier')}, ${skillPath('mkt-kane-gsb-research-builder')}.`,
    '3. Gom các video thành format lặp lại (cùng nhịp kể, cùng khung hình, cùng cách mở). Không gộp video ngắn với video dài vào một format (media short/long theo loại). Video lẻ không thuộc format nào thì bỏ qua.',
    '4. Mỗi format: kane_format_upsert {name, status:"watching", media, beats, coreDrivers, sources (tên creator), skill (nếu rõ), repeatCount (số video lặp trong danh sách), notes}. KHÔNG đặt status "confirmed": chủ tự xác nhận khi đủ 5 lần lặp có bằng chứng.',
    '5. Mỗi video thuộc format: kane_gsb_add {formatId, videoId, tier (gold/silver/bronze, bỏ trống thì tính từ ratio), eov, tactics, up (5 ô 0-2), down (4 ô 0-2)}. Có videoId thì không cần gửi title/url/views.',
    '6. Giả thuyết đáng kiểm bằng bài thật: kane_hypothesis_add {formatId, text}.',
    '7. Không đăng bài, không giao việc sản xuất, không tạo ý tưởng ở bước này.',
    '8. Xong hết: kane_task_done {kind:"kane-formats", note:"<số format, số dòng GSB, 1 câu>"} để AIOS báo chủ.',
    '',
    ...RULES,
  ].join('\n');
}

/** Giao kane-formats cho bot Chiến lược. Không có video đủ điều kiện thì 409. */
export async function dispatchFormats(ctx: ServerContext, input: DiscoverInput, deps: KaneDeps = {}): Promise<AgentTask> {
  const videos = await pickVideos(ctx, input);
  if (!videos.length) throw new KaneError('Chưa có video Dream 100 nào đủ điều kiện (ratio đủ cao). Hạ ngưỡng ratio hoặc quét thêm kênh.', 409);
  const bot = resolveBot(ctx, 'strategist');
  if ('error' in bot) throw new KaneError(bot.error, 409);
  const message = await discoverMessage(ctx, videos, learnFolder(ctx) || DEFAULT_FOLDER_ID);
  const note = `${videos.length} video${input.videoIds?.length ? ' đã chọn' : `, ratio ≥ ${input.minRatio ?? 3}`}`;
  return send(ctx, 'kane-formats', 'discover', bot.id, message, note, deps);
}
