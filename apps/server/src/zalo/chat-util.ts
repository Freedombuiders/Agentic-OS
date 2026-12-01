// Hàm thuần cho tính năng chat kiểu Zalo Web: cảm xúc, sticker, ảnh/tệp, trích dẫn. Không đụng DB.
import type { NormalizedMedia } from './types.js';

/** Hạn thu hồi an toàn (Zalo cho thu hồi trong khoảng 24 giờ; chừa lề 1 giờ). */
export const RECALL_WINDOW_MS = 23 * 3600_000;

/** Emoji hiển thị -> mã cảm xúc zca-js (Reactions). */
export const EMOJI_TO_ICON: Record<string, string> = {
  '👍': '/-strong', '❤️': '/-heart', '😆': ':>', '😮': ':o', '😭': ':-((', '😡': ':-h',
};
/** Mã cảm xúc Zalo -> emoji hiển thị (chiều nhận). Mã lạ: bỏ qua (undefined). */
const ICON_TO_EMOJI: Record<string, string> = {
  '/-strong': '👍', '/-heart': '❤️', ':>': '😆', ':o': '😮', ':-((': '😭', ':-h': '😡',
  ';xx': '❤️', ':))': '😆', ';-d': '😆', ':-o': '😮', ':((': '😭', '--b': '😭', '>-|': '😡',
  ':-*': '😘', ":')": '😂', '/-rose': '🌹', '/-break': '💔', '/-weak': '👎', '/-ok': '👌', '/-v': '✌️', '_()_': '🙏',
  ':handclap': '👏', '/-beer': '🍺', '/-bd': '🎂', '/-loveu': '🥰', ':-bye': '👋',
};
export const iconToEmoji = (icon: string): string | undefined => ICON_TO_EMOJI[icon];

/** Ảnh sticker từ id (best effort, theo cách Zalo Web dựng URL). Danh sách sticker thì dùng URL thật từ getStickersDetail. */
export const stickerUrl = (id: number | string): string => `https://zalo-api.zadn.vn/api/emoticon/sticker/webpc?eid=${id}&size=130`;

const num = (x: unknown): number | null => {
  const n = typeof x === 'string' ? Number(x) : typeof x === 'number' ? x : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};
const str = (x: unknown): string | null => (typeof x === 'string' && x ? x : null);
function parseJson(s: unknown): Record<string, any> {
  if (typeof s !== 'string' || !s) return {};
  try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

/** Nội dung object của Zalo -> media xem được. Trả null nếu không có gì để hiện. */
export function extractMedia(msgType: string, kind: string, content: any): NormalizedMedia | null {
  if (!content || typeof content !== 'object') return null;
  if (kind === 'sticker') {
    const id = content.id ?? content.stickerId;
    return id ? { url: stickerUrl(id), thumb: null, name: null, size: null, width: null, height: null } : null;
  }
  if (kind !== 'image' && kind !== 'file' && kind !== 'video') return null;
  const p = parseJson(content.params);
  const url = str(content.href) ?? str(p.rawUrl) ?? str(p.hdUrl);
  const thumb = str(content.thumb) ?? str(p.thumb);
  if (!url && !thumb) return null;
  return {
    url, thumb,
    name: kind === 'file' ? str(content.title) : null,
    size: num(p.fileSize) ?? num(p.size) ?? num(content.fileSize),
    width: num(p.width) ?? num(p.rawWidth), height: num(p.height) ?? num(p.rawHeight),
  };
}

/** Trích dẫn từ data.quote của Zalo -> chữ rút gọn. */
export function quoteSummary(msg: unknown, attach: unknown, cliMsgType: unknown): string {
  const m = typeof msg === 'string' ? msg.trim() : '';
  if (m && !m.startsWith('{')) return m.slice(0, 200);
  const t = Number(cliMsgType);
  if (t === 32) return '[Ảnh]';
  if (t === 36) return '[Sticker]';
  if (t === 46) return '[Tệp]';
  if (t === 44) return '[Video]';
  if (t === 49) return '[Ảnh động]';
  if (t === 31) return '[Tin thoại]';
  if (typeof attach === 'string' && attach) return '[Tin đính kèm]';
  return m ? '[Tin đính kèm]' : '';
}

/** Chữ rút gọn của một tin của mình (dùng làm nội dung trích dẫn). */
export function messageSummary(kind: string, text: string): string {
  if (kind === 'text' || kind === 'other') return text.slice(0, 200);
  const tag = kind === 'image' ? '[Ảnh]' : kind === 'sticker' ? '[Sticker]' : kind === 'video' ? '[Video]' : kind === 'file' ? '[Tệp]' : '';
  return tag && text && kind !== 'sticker' ? `${tag} ${text}`.slice(0, 200) : tag || text.slice(0, 200);
}
