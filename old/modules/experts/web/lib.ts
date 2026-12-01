// Types, labels and class names shared by the Theo dõi chuyên gia pages.

export type Platform = 'github' | 'reddit' | 'x';
export const PLATFORM_LABEL: Record<Platform, string> = { github: 'GitHub', reddit: 'Reddit', x: 'X' };

export interface Overview {
  settings: { enabled: boolean; hour: number; threshold: number; tregBudgetUsd: number; reddit: 'treg' | 'rss' };
  folder: string | null;
  agent: { id: string; name: string } | null;
  githubToken: boolean;
  treg: { ok: boolean; reason: string | null; link: string; spentUsd: number };
  dream: boolean;
  running: boolean;
  today: Run | null;
  people: number;
  latest: string | null;
}

export interface Run {
  day: string;
  trigger: 'schedule' | 'manual';
  status: 'running' | 'ok' | 'partial' | 'budget' | 'failed' | 'interrupted';
  accounts: number;
  scanned: number;
  failed: number;
  skipped: number;
  new_posts: number;
  outliers: number;
  cost_usd: number;
  log: string | null;
  started_at: number;
  finished_at: number | null;
}

export interface Account {
  id: string;
  platform: Platform;
  handle: string;
  url: string;
  status: 'active' | 'paused' | 'error';
  source: string | null;
  last_error: string | null;
  fail_days: number;
  last_scan_at: number | null;
  median: number | null;
  posts: number;
}

export interface Person {
  id: string;
  name: string;
  why: string | null;
  accounts: Account[];
}

export interface Post {
  id: string;
  platform: Platform;
  kind: string;
  url: string;
  title: string | null;
  text: string | null;
  posted_at: number | null;
  engagement: number | null;
  ratio: number | null;
  outlier_day: string | null;
  sent_to_dream: number;
  person: string;
  handle: string;
}

export interface Signal {
  id: string;
  type: 'outlier' | 'co_star' | 'new_repo';
  platform: Platform;
  people: string[];
  url: string;
  title: string | null;
  text: string | null;
  engagement: number | null;
  ratio: number | null;
  postId: string | null;
}

export interface Topic {
  ten: string;
  vi_sao: string;
  nguon: string[];
  y_tuong_video: string;
  hook: string;
  dinh_dang: string;
}

export interface Report {
  day: string;
  status: 'running' | 'done' | 'failed' | 'empty';
  title: string | null;
  reason: string | null;
  note_path: string | null;
  data: { answer: { tieu_de: string; tom_tat: string; chu_de: Topic[] } | null; signals: Signal[] } | null;
}

export const FORMAT_LABEL: Record<string, string> = {
  'giai-thich': 'Giải thích', 'huong-dan': 'Hướng dẫn', 'tin-nong': 'Tin nóng', 'so-sanh': 'So sánh', 'phan-ung': 'Phản ứng, bình luận', 'danh-sach': 'Danh sách', khac: 'Khác',
};
export const SIGNAL_LABEL: Record<Signal['type'], string> = { outlier: 'Bài vượt trội', co_star: 'Nhiều chuyên gia cùng star', new_repo: 'Repo, bản phát hành mới' };
export const RUN_LABEL: Record<Run['status'], string> = {
  running: 'Đang quét', ok: 'Xong', partial: 'Xong một phần', budget: 'Hết ngân sách Treg', failed: 'Lỗi', interrupted: 'Bị gián đoạn',
};

export const num = (n: number | null | undefined): string => (n === null || n === undefined ? '—' : n.toLocaleString('vi-VN'));
export const dateTime = (ms: number | null | undefined): string =>
  ms ? new Date(ms).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

export const INPUT =
  'px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-faint)] focus:border-[var(--color-accent)] focus:outline-none min-w-0';
export const BTN_PRIMARY =
  'inline-flex items-center justify-center min-h-[40px] px-4 rounded-md bg-[var(--color-accent)] text-[13px] font-semibold text-[var(--color-on-accent)] hover:bg-[var(--color-accent-hover)] disabled:opacity-40 border-0 cursor-pointer';
export const BTN_SM =
  'inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-[var(--color-border-strong)] bg-transparent text-[12px] text-[var(--color-text)] hover:bg-[var(--color-control-hover)] disabled:opacity-40 cursor-pointer';
export const CARD = 'flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4';
export const MUTED = 'text-[13px] text-[var(--color-text-muted)]';
