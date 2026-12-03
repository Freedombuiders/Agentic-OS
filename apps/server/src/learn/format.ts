import { BRAIN_PATHS } from '@aios/shared';
// Ánh xạ thuần từ một bài đăng (bảng mkt_posts + số đo Rocket) sang ghi chú `bai-dang`: đường dẫn, khoá viết lúc tạo,
// danh sách `so_do` (mỗi mốc một mục, gộp, không ghi đè mốc khác) và khối máy quản lý hiện các mốc dạng bảng. Không I/O.

export const NOTE_DIR: string = BRAIN_PATHS.posts;
export const LESSON_DIR: string = BRAIN_PATHS.lessons;
export const WEEKLY_DIR: string = BRAIN_PATHS.weekly;
export const BLOCK_NAME = 'so-do';
export const DEFAULT_TZ = 'Asia/Ho_Chi_Minh';

/** Các mốc cố định theo thời gian; 'latest' không dùng để so. */
export const MILESTONES = ['1h', '6h', '24h', '3d', '7d', '28d'] as const;
export const MILESTONE_ORDER: readonly string[] = [...MILESTONES, 'latest'];
export const MILESTONE_LABELS: Record<string, string> = {
  '1h': '1 giờ', '6h': '6 giờ', '24h': '24 giờ', '3d': '3 ngày', '7d': '7 ngày', '28d': '28 ngày', latest: 'Mới nhất',
};
export const MILESTONE_HOURS: Record<string, number> = { '1h': 1, '6h': 6, '24h': 24, '3d': 72, '7d': 168, '28d': 672 };

/** Loại bài của Facebook/Rocket → `dinh_dang`. */
export const FORMAT_TO_DINH_DANG: Record<string, string> = {
  reel: 'video-ngan', video: 'video', photo: 'anh', album: 'album', text: 'chu', link: 'lien-ket',
};
export const DINH_DANG_LABELS: Record<string, string> = {
  'video-ngan': 'Video ngắn', video: 'Video', anh: 'Ảnh', album: 'Album', chu: 'Chữ', 'lien-ket': 'Liên kết',
};
export const VIDEO_FORMATS = new Set(['video-ngan', 'video']);

/** Giá trị `mo_dau` và nhãn. */
export const MO_DAU_LABELS: Record<string, string> = {
  'cau-hoi': 'Câu hỏi', 'con-so': 'Con số', 'ten-san-pham': 'Tên sản phẩm', 'cau-chuyen': 'Câu chuyện', 'chi-loi-sai': 'Chỉ lỗi sai',
};

/** Slug ASCII chữ thường: bỏ dấu tiếng Việt, đ → d, còn lại → '-'. */
export function slugify(text: string, maxLen = 60): string {
  const s = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const dash = cut.lastIndexOf('-');
  return (dash > maxLen / 2 ? cut.slice(0, dash) : cut).replace(/-+$/g, '');
}

/** Một bài đăng đã ghép số đo; mọi số thiếu là undefined (không bao giờ 0). */
export interface LearnPost {
  /** id dòng mkt_posts */
  id: string;
  /** mã bài trên Facebook (nếu có) */
  fbPostId?: string;
  text: string;
  permalink?: string;
  /** epoch giây */
  publishedAt: number;
  /** loại bài: reel | video | photo | album | text | link; thiếu thì để trống */
  format?: string;
  videoLengthS?: number;
}

/** Số đo một lần chụp. Chỉ những trường Rocket trả về. */
export interface Snapshot {
  milestone: string;
  /** epoch giây */
  capturedAt: number;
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
  /** % = (cảm xúc + bình luận + chia sẻ) / reach × 100; chỉ có khi đủ dữ liệu */
  er?: number;
}

function firstLine(text: string): string {
  return text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? '';
}

export function titleOf(c: Pick<LearnPost, 'text' | 'id'>): string {
  const t = firstLine(c.text);
  if (!t) return `Bài ${c.id}`;
  return t.length > 90 ? `${t.slice(0, 87).trimEnd()}…` : t;
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function parts(sec: number, tz: string): Record<string, string> {
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: 'h23', timeZoneName: 'longOffset',
    });
  } catch {
    return parts(sec, DEFAULT_TZ);
  }
  return Object.fromEntries(fmt.formatToParts(new Date(sec * 1000)).map((p) => [p.type, p.value]));
}

/** `2026-11-24` theo múi giờ. */
export function localDate(sec: number, tz: string): string {
  const p = parts(sec, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

/** `2026-11-24T19:00:00+07:00` theo múi giờ. */
export function localIso(sec: number, tz: string): string {
  const p = parts(sec, tz);
  const off = (p.timeZoneName ?? 'GMT').replace(/^GMT/, '') || '+00:00';
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${off === 'Z' ? 'Z' : off}`;
}

/** `<NOTE_DIR>/<ngày>-<slug>.md`; `withId` thêm mã bài khi tên đã bị bài khác dùng. */
export function notePath(c: LearnPost, tz: string, withId = false): string {
  const slug = slugify(titleOf(c), 50) || 'bai';
  const suffix = withId ? `-${slugify(c.fbPostId ?? c.id, 24)}` : '';
  return `${NOTE_DIR}/${localDate(c.publishedAt, tz)}-${slug}${suffix}.md`;
}

/** Mốc cố định mà một bài đang ở trong khoảng của nó (đủ tuổi mốc, chưa tới mốc kế); null nếu chưa tới 1 giờ hoặc quá 35 ngày. */
export function milestoneFor(ageHours: number): string | null {
  if (ageHours < 1) return null;
  for (let i = MILESTONES.length - 1; i >= 0; i--) {
    const m = MILESTONES[i]!;
    if (ageHours < MILESTONE_HOURS[m]!) continue;
    const next = MILESTONES[i + 1];
    const limit = next ? MILESTONE_HOURS[next]! : 35 * 24;
    return ageHours < limit ? m : null;
  }
  return null;
}

/** Khoá viết lúc tạo; khoá không có giá trị bị bỏ, không ghi 0 hay ''. */
export function initialData(c: LearnPost, tz: string, snapshots: readonly Snapshot[] = []): Record<string, unknown> {
  const dinhDang = c.format ? FORMAT_TO_DINH_DANG[c.format] : undefined;
  const soDo = mergeSoDo([], snapshots, tz);
  const data: Record<string, unknown> = {
    loai: 'bai-dang',
    id: c.id,
    nen_tang: 'facebook',
    tieu_de: titleOf(c),
    dinh_dang: dinhDang,
    do_dai: dinhDang && VIDEO_FORMATS.has(dinhDang) && c.videoLengthS ? Math.round(c.videoLengthS) : undefined,
    so_chu: c.text.trim() ? wordCount(c.text) : undefined,
    dang_luc: localIso(c.publishedAt, tz),
    ma_bai: c.fbPostId,
    link: c.permalink || undefined,
    so_do: soDo.length ? soDo : undefined,
    moc_da_do: soDo.length ? measuredMilestones(soDo) : undefined,
  };
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
}

export type SoDoEntry = Record<string, unknown> & { moc: string };

const round = (n: number, dp: number) => Math.round((n + Number.EPSILON) * 10 ** dp) / 10 ** dp;

/** Một mục `so_do`: chỉ giá trị Rocket có trả (thiếu thì vắng khoá). */
export function soDoEntry(s: Snapshot, tz: string): SoDoEntry {
  const e: SoDoEntry = { moc: s.milestone, luc_do: localIso(s.capturedAt, tz) };
  const put = (key: string, v: number | null | undefined, dp = 0) => {
    if (v !== null && v !== undefined && Number.isFinite(v)) e[key] = dp ? round(v, dp) : Math.round(v);
  };
  put('reach', s.reach);
  put('er', s.er, 2);
  put('tb_xem', s.avgWatchS, 1);
  put('hien_thi', s.impressions);
  put('cam_xuc', s.reactions);
  put('binh_luan', s.comments);
  put('chia_se', s.shares);
  put('click', s.clicks);
  put('xem_3s', s.videoViews3s);
  put('theo_doi', s.follows);
  put('luu', s.saves);
  return e;
}

/** Khoá của một mục `so_do` mà máy ghi. */
const MACHINE_KEYS = new Set(['moc', 'luc_do', 'reach', 'er', 'tb_xem', 'hien_thi', 'cam_xuc', 'binh_luan', 'chia_se', 'click', 'xem_3s', 'theo_doi', 'luu']);

const orderOf = (moc: string) => {
  const i = MILESTONE_ORDER.indexOf(moc);
  return i === -1 ? MILESTONE_ORDER.length : i;
};

/**
 * `so_do` của ghi chú với mỗi mốc có số đo mới được thay bằng số của máy. Mục của mốc khác (kể cả chủ tự gõ) giữ nguyên;
 * khoá chủ thêm vào một mục được giữ. Sắp theo thứ tự mốc.
 */
export function mergeSoDo(existing: unknown, snapshots: readonly Snapshot[], tz: string): SoDoEntry[] {
  const byMoc = new Map<string, SoDoEntry>();
  const kept: SoDoEntry[] = [];
  if (Array.isArray(existing)) {
    for (const e of existing) {
      if (e && typeof e === 'object' && typeof (e as { moc?: unknown }).moc === 'string') byMoc.set((e as SoDoEntry).moc, e as SoDoEntry);
      else kept.push(e as SoDoEntry); // không hiểu mục này: để lại cho chủ
    }
  }
  for (const s of snapshots) {
    const owner = Object.entries(byMoc.get(s.milestone) ?? {}).filter(([k]) => !MACHINE_KEYS.has(k));
    byMoc.set(s.milestone, { ...soDoEntry(s, tz), ...Object.fromEntries(owner) });
  }
  const list = [...byMoc.values()].sort((a, b) => orderOf(a.moc) - orderOf(b.moc));
  return [...list, ...kept];
}

export function measuredMilestones(soDo: readonly SoDoEntry[]): string[] {
  return MILESTONES.filter((m) => soDo.some((e) => e?.moc === m));
}

const fmtInt = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('vi-VN') : '—');
const fmtPct = (v: unknown) => (typeof v === 'number' ? `${v.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%` : '—');
const fmtSec = (v: unknown) => (typeof v === 'number' ? `${v.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây` : '—');
const fmtWhen = (v: unknown) => (typeof v === 'string' ? v.replace('T', ' ').slice(0, 16) : '—');

/** Chữ của khối máy quản lý: bảng ngắn các mốc. */
export function blockMarkdown(soDo: readonly SoDoEntry[]): string {
  const rows = soDo.filter((e) => e && typeof e.moc === 'string');
  if (!rows.length) return '_Chưa có số đo. Máy đo ở các mốc 1 giờ, 6 giờ, 24 giờ, 3 ngày, 7 ngày và 28 ngày khi Rocket AI trả số._\n';
  const lines = [
    '| Mốc | Lúc đo | Reach | ER | Xem TB | Bình luận | Chia sẻ |',
    '|---|---|---:|---:|---:|---:|---:|',
    ...rows.map((e) => `| ${MILESTONE_LABELS[e.moc] ?? e.moc} | ${fmtWhen(e.luc_do)} | ${fmtInt(e.reach)} | ${fmtPct(e.er)} | ${fmtSec(e.tb_xem)} | ${fmtInt(e.binh_luan)} | ${fmtInt(e.chia_se)} |`),
  ];
  return `${lines.join('\n')}\n\n_Máy ghi từ số liệu Rocket AI; ô "—" là Rocket không trả số đó._\n`;
}

/** Thân ghi chú mới: phần của chủ (tiêu đề, nội dung bài, chỗ ghi chú) rồi khối máy quản lý. */
export function initialBody(c: LearnPost, soDo: readonly SoDoEntry[]): string {
  const text = c.text.trim();
  const out = [`# ${titleOf(c)}`, ''];
  if (text) out.push(text, '');
  out.push('## Ghi chú', '', '', '## Số đo theo mốc', '', `<!-- aios:begin ${BLOCK_NAME} -->`, blockMarkdown(soDo).replace(/\n$/, ''), `<!-- aios:end ${BLOCK_NAME} -->`, '');
  return out.join('\n');
}
