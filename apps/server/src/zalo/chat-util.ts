// Hàm thuần cho tính năng chat kiểu Zalo Web: cảm xúc, sticker, ảnh/tệp, liên kết/YouTube, trích dẫn. Không đụng DB.
import type { NormalizedLink, NormalizedMedia } from './types.js';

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
const str = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : null);
const httpUrl = (x: unknown): string | null => {
  const s = str(x);
  return s && /^https?:\/\/\S+$/i.test(s) ? s : null;
};
const hostnameOf = (rawUrl: string): string | null => {
  try { return new URL(rawUrl).hostname || null; } catch { return null; }
};
function parseJson(s: unknown): Record<string, any> {
  if (typeof s !== 'string' || !s) return {};
  try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

function parseYoutubeTime(raw: string | null): number | null {
  if (!raw) return null;
  const s = raw.trim();
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return n > 0 ? n : null;
  }
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i.exec(s);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  const sec = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return sec > 0 ? sec : null;
}

/** Tách mã video YouTube (11 ký tự) và mốc thời gian bắt đầu từ URL (watch, youtu.be, shorts, live, embed). */
export function parseYoutubeUrl(rawUrl: string): { videoId: string; start: number | null } | null {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase().replace(/^(?:www|m|music)\./, '');
    let id: string | null = null;
    if (host === 'youtu.be') {
      id = /^\/([A-Za-z0-9_-]{11})(?:\/|$)/.exec(u.pathname)?.[1] ?? null;
    } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname === '/watch') {
        const v = u.searchParams.get('v') ?? '';
        id = /^[A-Za-z0-9_-]{11}$/.test(v) ? v : null;
      } else {
        id = /^\/(?:shorts|live|embed|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/.exec(u.pathname)?.[1] ?? null;
      }
    }
    if (!id) return null;
    const hashTime = /(?:^|[&#?])t=([^&]+)/i.exec(u.hash)?.[1] ?? null;
    const start = parseYoutubeTime(u.searchParams.get('t') ?? u.searchParams.get('start') ?? hashTime);
    return { videoId: id, start };
  } catch {
    return null;
  }
}

export const youtubeThumbUrl = (videoId: string): string => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

/** Tìm link video YouTube đầu tiên trong nội dung chữ thuần. */
export function extractYoutubeFromText(text: string): NormalizedLink | null {
  if (!text) return null;
  const re = /https?:\/\/[^\s<>"']+/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const url = m[0].replace(/[.,;:!?)>\]]+$/, '');
    const yt = parseYoutubeUrl(url);
    if (yt) {
      return {
        url,
        title: null,
        desc: null,
        thumb: youtubeThumbUrl(yt.videoId),
        domain: 'www.youtube.com',
        youtubeId: yt.videoId,
        youtubeStart: yt.start,
      };
    }
  }
  return null;
}

/** Gói liên kết của Zalo (chat.recommended / recommened.link / chat.link) -> chữ gốc + thẻ xem trước. */
export function extractRichLink(msgType: string | null | undefined, content: any): { text: string; link: NormalizedLink } | null {
  if (!content || typeof content !== 'object') return null;
  const action = typeof content.action === 'string' ? content.action : '';
  const isLink = msgType === 'chat.link' || action === 'recommened.link' || action === 'recommended.link' || (msgType === 'chat.recommended' && !action);
  if (!isLink) return null;
  const href = httpUrl(content.href);
  if (!href) return null;
  const p = parseJson(content.params);
  const rawTitle = typeof content.title === 'string' && content.title.trim() ? content.title : null;
  const messageText = rawTitle ?? href;
  const mediaTitle = str(p.mediaTitle) ?? (rawTitle && rawTitle.trim() !== href && !rawTitle.includes(href) ? rawTitle.trim() : null);
  const yt = parseYoutubeUrl(href);
  return {
    text: messageText,
    link: {
      url: href,
      title: mediaTitle,
      desc: str(content.description),
      thumb: httpUrl(content.thumb) ?? (yt ? youtubeThumbUrl(yt.videoId) : null),
      domain: str(p.src) ?? (yt ? 'www.youtube.com' : hostnameOf(href)),
      youtubeId: yt?.videoId ?? null,
      youtubeStart: yt?.start ?? null,
    },
  };
}

/** Chuẩn hoá lại kind/text/link khi trả API (hỗ trợ luôn tin cũ đã lưu kind='other' trong DB). */
export function resolveMessageContent(
  kind: string,
  msgType: string | null | undefined,
  text: string,
  content: unknown,
): { kind: string; text: string; link: NormalizedLink | null } {
  const rich = extractRichLink(msgType, content);
  if (rich) return { kind: 'link', text: rich.text, link: rich.link };
  if (content && typeof content === 'object' && (content as any).action === 'rtf' && typeof (content as any).title === 'string') {
    const rtfText = (content as any).title || text;
    return { kind: 'text', text: rtfText, link: extractYoutubeFromText(rtfText) };
  }
  if (kind === 'text' || kind === 'link' || kind === 'other') {
    const ytLink = extractYoutubeFromText(text);
    if (ytLink) return { kind: kind === 'other' ? 'link' : kind, text, link: ytLink };
  }
  return { kind, text, link: null };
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
  if (t === 38 && typeof attach === 'string' && attach) {
    const a = parseJson(attach);
    const linkText = str(a.title) ?? str(a.href);
    if (linkText) return linkText.slice(0, 200);
  }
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
  if (kind === 'text' || kind === 'link' || kind === 'other') return text.slice(0, 200);
  const tag = kind === 'image' ? '[Ảnh]' : kind === 'sticker' ? '[Sticker]' : kind === 'video' ? '[Video]' : kind === 'file' ? '[Tệp]' : '';
  return tag && text && kind !== 'sticker' ? `${tag} ${text}`.slice(0, 200) : tag || text.slice(0, 200);
}
