// Số đo bài đăng từ Rocket AI. Marketing chưa lưu số đo (bảng mkt_posts chỉ có chữ, trạng thái, link), nên module Học
// tự đọc `list_page_posts` (số liệu đọc trực tiếp từ Facebook) qua client của marketing, mỗi lần đồng bộ.
// Chỉ ghi trường nào Rocket thật sự trả; thiếu thì bỏ, không bao giờ 0.
import type { ServerContext } from '../context.js';
import { getMarketingService } from '../marketing/service.js';
import { MILESTONE_HOURS, milestoneFor, type Snapshot } from './format.js';

export interface PostMetrics {
  /** reel | video | photo | album | text | link */
  format?: string;
  videoLengthS?: number;
  reach?: number;
  impressions?: number;
  reactions?: number;
  comments?: number;
  shares?: number;
  clicks?: number;
  videoViews3s?: number;
  avgWatchS?: number;
  follows?: number;
  saves?: number;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Số từ number, chuỗi số, hoặc `{count|total_count|value|summary:{total_count}}`. */
function numOf(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : undefined;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  }
  if (isObj(v)) {
    for (const k of ['count', 'total_count', 'totalCount', 'value', 'total']) {
      const n = numOf(v[k]);
      if (n !== undefined) return n;
    }
    if (isObj(v.summary)) return numOf(v.summary.total_count ?? v.summary.totalCount);
  }
  return undefined;
}

const pick = (srcs: Obj[], keys: string[]): number | undefined => {
  for (const s of srcs) for (const k of keys) {
    const n = numOf(s[k]);
    if (n !== undefined) return n;
  }
  return undefined;
};

export function formatOfPost(p: Obj): string | undefined {
  const raw = [p.type, p.postType, p.statusType, p.status_type, p.mediaType, p.format].find((x) => typeof x === 'string') as string | undefined;
  const t = raw?.toLowerCase() ?? '';
  if (!t) return undefined;
  if (t.includes('reel')) return 'reel';
  if (t.includes('album')) return 'album';
  if (t.includes('video')) return 'video';
  if (t.includes('photo') || t.includes('image')) return 'photo';
  if (t.includes('link') || t.includes('share')) return 'link';
  if (t.includes('status') || t.includes('text')) return 'text';
  return undefined;
}

/** Đọc một bài từ `list_page_posts`; chấp nhận số nằm ở gốc hay trong insights/metrics/stats. */
export function parsePagePost(p: unknown): PostMetrics {
  if (!isObj(p)) return {};
  const srcs: Obj[] = [p, ...['insights', 'metrics', 'stats', 'engagement'].map((k) => p[k]).filter(isObj)];
  const m: PostMetrics = {};
  const fmt = formatOfPost(p);
  if (fmt) m.format = fmt;
  const set = <K extends keyof PostMetrics>(k: K, v: number | undefined) => { if (v !== undefined) (m as Record<string, unknown>)[k] = v; };
  set('videoLengthS', pick(srcs, ['videoLengthS', 'videoLength', 'lengthSeconds', 'duration']));
  set('reach', pick(srcs, ['reach', 'postReach', 'reachCount', 'uniqueImpressions']));
  set('impressions', pick(srcs, ['impressions', 'views', 'impressionCount']));
  set('reactions', pick(srcs, ['reactions', 'reactionCount', 'reactionsCount', 'likes', 'likeCount']));
  set('comments', pick(srcs, ['comments', 'commentCount', 'commentsCount']));
  set('shares', pick(srcs, ['shares', 'shareCount', 'sharesCount']));
  set('clicks', pick(srcs, ['clicks', 'linkClicks', 'clickCount']));
  set('videoViews3s', pick(srcs, ['videoViews3s', 'video_views_3s', 'views3s']));
  set('avgWatchS', pick(srcs, ['avgWatchS', 'avgWatchSeconds', 'avgWatchTime']));
  set('follows', pick(srcs, ['follows', 'newFollows']));
  set('saves', pick(srcs, ['saves', 'saveCount']));
  return m;
}

/** ER % = (cảm xúc + bình luận + chia sẻ) / reach × 100. Thiếu reach hoặc thiếu cả ba số tương tác thì không có ER. */
export function erOf(m: PostMetrics): number | undefined {
  if (!m.reach || m.reach <= 0) return undefined;
  const parts = [m.reactions, m.comments, m.shares].filter((x): x is number => x !== undefined);
  if (!parts.length) return undefined;
  return (parts.reduce((a, b) => a + b, 0) / m.reach) * 100;
}

const METRIC_KEYS = ['reach', 'impressions', 'reactions', 'comments', 'shares', 'clicks', 'videoViews3s', 'avgWatchS', 'follows', 'saves'] as const;

/** Số đo của bài ở mốc mà tuổi của nó đang nằm trong; null khi chưa tới mốc đầu, quá hạn mốc cuối, hoặc Rocket không trả số nào. */
export function snapshotFor(m: PostMetrics | undefined, publishedAt: number, nowSec: number): Snapshot | null {
  if (!m) return null;
  const milestone = milestoneFor((nowSec - publishedAt) / 3600);
  if (!milestone || !(milestone in MILESTONE_HOURS)) return null;
  const snap: Snapshot = { milestone, capturedAt: nowSec };
  let any = false;
  for (const k of METRIC_KEYS) {
    const v = m[k];
    if (v !== undefined) { (snap as unknown as Record<string, number>)[k] = v; any = true; }
  }
  if (!any) return null;
  const er = erOf(m);
  if (er !== undefined) snap.er = er;
  return snap;
}

/** Bài cần số đo: mã bài ngoài, hộp thư của kênh, thời điểm đăng. */
export interface Candidate { extId: string; inboxId: string; publishedAt: number }

/** Khoá = mã bài Facebook (cả dạng đầy đủ '<page>_<bài>' lẫn phần sau dấu '_'). */
export type MetricsSource = (cands: Candidate[]) => Promise<Map<string, PostMetrics>>;

const COMMENT_CAP = 100;

/**
 * Nguồn thật. Rocket AI hiện KHÔNG trả reach/cảm xúc/chia sẻ cho bài (list_page_posts chỉ có id, giờ, nội dung, link).
 * Số duy nhất đọc được là bình luận: đếm qua `list_post_comments` cho từng bài ở mốc đang cần. Chạm trần ${COMMENT_CAP}
 * thì bỏ (chỉ là cận dưới, không ghi). Không có reach nên không có ER; các ô ER hiện "chưa đo" cho tới khi Rocket có số đó.
 * Lỗi xác thực/mạng của một bài thì bỏ bài đó.
 */
export function rocketMetricsSource(ctx: ServerContext): MetricsSource {
  return async (cands) => {
    const out = new Map<string, PostMetrics>();
    const client = getMarketingService(ctx).client();
    if (!client) return out;
    for (const c of cands) {
      try {
        const res = await client.callTool<unknown>('list_post_comments', { inboxId: c.inboxId, postId: c.extId, limit: COMMENT_CAP });
        const list = isObj(res) && Array.isArray(res.comments) ? res.comments : Array.isArray(res) ? res : null;
        if (!list || list.length >= COMMENT_CAP) continue;
        const m: PostMetrics = { comments: list.length };
        out.set(c.extId, m);
        const tail = c.extId.split('_').pop();
        if (tail && tail !== c.extId) out.set(tail, m);
      } catch { /* bỏ bài này */ }
    }
    return out;
  };
}
