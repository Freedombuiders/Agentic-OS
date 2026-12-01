// Types and labels shared by the Dream 100 pages.

export interface ToolStatus {
  tool: 'yt-dlp' | 'ffmpeg' | 'ffprobe';
  path: string | null;
  fix?: string;
}

export interface Overview {
  folder: string | null;
  folderError: string | null;
  channels: number;
  maxChannels: number;
  agent: { id: string; name: string; images: boolean } | null;
  agents: { id: string; name: string; images: boolean }[];
  tools: ToolStatus[];
}

export interface Channel {
  id: string;
  platform: string;
  url: string;
  handle: string;
  why: string | null;
  folder_id: string;
  note_path: string | null;
  created_at: number;
  videos: number;
  status: 'active' | 'paused' | 'error';
  source: string | null;
  last_error: string | null;
  fail_days: number;
  last_scan_at: number | null;
  median_views: number | null;
  /** videos seen by the scan, outliers picked, videos posted in the last 7 days */
  tracked: number;
  outliers: number;
  perWeek: number;
}

export interface ScanRun {
  day: string;
  trigger: 'schedule' | 'manual';
  status: 'running' | 'ok' | 'partial' | 'budget' | 'failed' | 'interrupted';
  channels: number;
  scanned: number;
  failed: number;
  skipped: number;
  new_videos: number;
  outliers: number;
  cost_usd: number;
  cost_unknown: number;
  log: string | null;
  started_at: number;
  finished_at: number | null;
}

export interface ScanSources {
  tiktok: 'ytdlp' | 'apify' | 'treg';
  instagram: 'apify' | 'treg';
  youtube: 'rss' | 'treg';
}

export interface ScanDto {
  settings: { enabled: boolean; budgetUsd: number; reserveUsd: number; tregBudgetUsd: number; sources: ScanSources; threshold: number; minViews: number; minEngagementPct: number; maxPerDay: number; hour: number; timezone: string };
  today: string;
  running: boolean;
  run: ScanRun | null;
  runs: ScanRun[];
  apify: { tokens: number; spentUsd: number };
  /** Treg for the platforms the owner set to Treg; `reason` is set when Dream 100 may not use it (Kết nối › Treg) */
  treg: { chosen: (keyof ScanSources)[]; ok: boolean; reason: string | null; link: string; spentUsd: number; endpoints: Record<string, string> };
  spend: { month: string; totalUsd: number; lines: { provider: string; module: string; usd: number; runs: number }[]; unknown: number; open: number; runs: number };
  channels: { active: number; paused: number; error: number; needApify: number; needTreg: number };
}

export interface Outlier {
  id: string;
  channel_id: string;
  channel_handle: string;
  platform: string;
  url: string;
  title: string | null;
  posted_at: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  captured_at: number | null;
  age_h: number | null;
  ratio: number | null;
  median_views: number | null;
  age_bucket: string | null;
  age_label: string | null;
  picked_day: string;
  analysis_id: string | null;
  analysis_status: 'queued' | 'running' | 'done' | 'failed' | null;
}

export const SOURCE_LABEL: Record<string, string> = { rss: 'RSS, miễn phí', ytdlp: 'yt-dlp, miễn phí', dtk: 'Douyin API tự chạy, miễn phí', apify: 'Apify', none: 'Chưa có nguồn', fake: 'Thử nghiệm' };

export const usdText = (n: number | null | undefined): string =>
  n === null || n === undefined ? '—' : `${n.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;

export const ageText = (h: number | null): string => {
  if (h === null) return 'chưa rõ tuổi';
  if (h < 48) return `${Math.round(h)} giờ tuổi`;
  return `${Math.round(h / 24)} ngày tuổi`;
};

export interface Video {
  id: string;
  channel_id: string | null;
  channel_handle: string | null;
  url: string;
  folder_id: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  step: string | null;
  reason: string | null;
  platform: string | null;
  title: string | null;
  uploader: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  captured_at: number | null;
  duration_s: number | null;
  cuts: number | null;
  cuts_per_min: number | null;
  cuts_first3s: number | null;
  longest_scene_s: number | null;
  has_subtitles: number | null;
  used_frames: number | null;
  mo_dau: string | null;
  cau_truc: string | null;
  keu_goi: string | null;
  giay_keu_goi: number | null;
  label_note: string | null;
  note_path: string | null;
  created_at: number;
}

export const PLATFORM_LABEL: Record<string, string> = {
  youtube: 'YouTube', tiktok: 'TikTok', douyin: 'Douyin', facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', web: 'Trang web',
};

export const LABEL_TEXT: Record<string, string> = {
  'cau-hoi': 'Câu hỏi', 'con-so': 'Con số', 'ten-san-pham': 'Nêu tên sản phẩm', 'cau-chuyen': 'Câu chuyện', 'chi-loi-sai': 'Chỉ ra lỗi sai',
  'van-de-giai-phap': 'Vấn đề rồi cách giải', 'huong-dan-buoc': 'Hướng dẫn từng bước', 'danh-sach': 'Danh sách', 'truoc-sau': 'Trước và sau',
  'so-sanh': 'So sánh', 'giai-thich': 'Giải thích một điều', 'trai-nghiem': 'Trải nghiệm, đánh giá', 'hau-truong': 'Hậu trường', khac: 'Kiểu khác',
  'theo-doi': 'Mời theo dõi', 'binh-luan': 'Mời bình luận', 'luu-chia-se': 'Mời lưu hoặc chia sẻ', 'mua-hang': 'Mời mua', 'nhan-tin': 'Mời nhắn tin',
  'xem-tiep': 'Mời xem tiếp', 'khong-co': 'Không kêu gọi', 'thieu-du-lieu': 'Thiếu dữ liệu',
};

export const STEP_LABEL: Record<string, string> = {
  tai: 'Đang tải video', do: 'Đang đo nhịp cắt', 'khung-hinh': 'Đang trích khung hình', 'gan-nhan': 'Bot đang gắn nhãn',
};

export const num = (n: number | null | undefined, digits = 0): string =>
  n === null || n === undefined ? '—' : n.toLocaleString('vi-VN', { maximumFractionDigits: digits });

export function lengthText(s: number | null): string {
  if (s === null) return 'chưa rõ độ dài';
  const r = Math.round(s);
  if (r < 60) return `${r} giây`;
  const m = Math.floor(r / 60);
  const rest = r % 60;
  return rest ? `${m} phút ${rest}` : `${m} phút`;
}

export const dateTime = (ms: number | null): string =>
  ms ? new Date(ms).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }) : '—';

// ── D2: formulas and daily suggestions ─────────────────────────────────

export type FormulaState = 'chua-thu' | 'co-ve-hop' | 'hop' | 'chua-hop';

export interface Formula {
  slug: string;
  path: string;
  name: string;
  moDau: string | null;
  cauTruc: string | null;
  maxLen: number | null;
  cutsPerMin: number | null;
  pillar: string | null;
  kyVong: number;
  evidence: number;
  made: number;
  result: number | null;
  ratio: number | null;
  state: FormulaState;
  stateLabel: string;
  exploratory: boolean;
  version: number;
  rejections: number;
}

export interface FormulaProposal {
  id: number;
  moDau: string;
  cauTruc: string;
  label: string;
  suggestedName: string;
  maxDuration: number | null;
  videos: Array<{ id: string; title: string | null; channel: string | null; views: number | null; durationS: number | null; notePath: string | null }>;
  createdAt: number;
}

export interface FormulasDto {
  folder: string | null;
  formulas: Formula[];
  proposals: FormulaProposal[];
  options: { moDau: { value: string; label: string }[]; cauTruc: { value: string; label: string }[] };
}

export interface PostComparison {
  moc: string;
  er?: number | null;
  trung_vi_kenh?: number | null;
  so_bai_nen?: number | null;
  ti_le?: number | null;
  ky_vong?: number | null;
  so_voi_ky_vong?: number | null;
}

export interface FormulaDetailDto {
  formula: Formula;
  body: string;
  result: { da_lam: number; ket_qua: number | null; ti_le_trung_vi: number | null; trang_thai: FormulaState; tham_do: boolean; label: string };
  posts: Array<{ path: string; title: string; publishedAt: string | null; comparisons: PostComparison[] }>;
  videos: Video[];
  remark: string | null;
}

export interface Idea {
  day: string;
  slot: number;
  formula_slug: string;
  formula_version: number;
  kind: 'hop' | 'thu';
  source_video_slug: string | null;
  expected_ratio: number;
  tru_cot: string | null;
  tieu_de: string;
  cau_mo_dau: string;
  viec_can_lam: string;
  nen_tang: string;
  status: 'new' | 'later' | 'given' | 'rejected';
  reject_reason: string | null;
  content_id: number | null;
  task_id: number | null;
  formula: Formula | null;
}

export interface IdeasDto {
  day: string;
  today: string;
  run: { day: string; status: 'running' | 'done'; picked: number; written: number; note_path: string | null; log: string | null; finished_at: number | null } | null;
  items: Idea[];
  history: { suggested: number; given: number; rejected: number; later: number };
}

/** Colours of a formula state (Formulas.dc.html). */
export const STATE_STYLE: Record<FormulaState, { bg: string; fg: string; edge: string }> = {
  hop: { bg: 'var(--primary)', fg: 'var(--foreground)', edge: 'var(--primary)' },
  'co-ve-hop': { bg: 'var(--secondary)', fg: 'var(--foreground)', edge: 'var(--primary)' },
  'chua-hop': { bg: 'var(--muted)', fg: 'var(--foreground)', edge: 'var(--border)' },
  'chua-thu': { bg: 'var(--muted)', fg: 'var(--muted-foreground)', edge: 'var(--border)' },
};

/** "gấp 1,57 lần" / "cao hơn 57%" style texts for a ratio to the channel median. */
export function vsMedianText(ratio: number | null): string {
  if (ratio === null) return 'chưa có số';
  const pct = Math.round((ratio - 1) * 100);
  return pct >= 0 ? `cao hơn trung vị kênh ${pct}%` : `thấp hơn trung vị kênh ${-pct}%`;
}

/** One card of the "Video nổi bật" grid (GET /api/m/dream/feed). */
export interface FeedItem {
  id: string;
  channel_id: string;
  channel_handle: string;
  platform: string;
  url: string;
  title: string | null;
  thumbnail: string | null;
  posted_at: number | null;
  duration_s: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  ratio: number | null;
  median_views: number | null;
  age_bucket: string | null;
  age_label: string | null;
  picked_day: string | null;
  analysis_id: string | null;
  analysis_status: 'queued' | 'running' | 'done' | 'failed' | null;
}

export interface FeedDto {
  items: FeedItem[];
  kpis: { channels: number; maxChannels: number; new24h: number; outliers7d: number; strong7d: number; spentUsd: number };
  threshold: number;
}

/** 1234 → "1,2 N", 2_300_000 → "2,3 tr". */
export function shortNum(n: number | null | undefined): string {
  if (n == null) return '—';
  const f = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: v < 10 ? 1 : 0 });
  if (n >= 1e9) return `${f(n / 1e9)} tỉ`;
  if (n >= 1e6) return `${f(n / 1e6)} tr`;
  if (n >= 1e3) return `${f(n / 1e3)} N`;
  return n.toLocaleString('vi-VN');
}

/** "3 giờ trước", "2 ngày trước". */
export function agoText(ms: number | null, now = Date.now()): string {
  if (!ms) return '—';
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} phút trước`;
  if (s < 86_400) return `${Math.round(s / 3600)} giờ trước`;
  if (s < 30 * 86_400) return `${Math.round(s / 86_400)} ngày trước`;
  return new Date(ms).toLocaleDateString('vi-VN');
}

export const ratioText = (r: number | null): string => (r == null ? '—' : `×${r.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}`);
