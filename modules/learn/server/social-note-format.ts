// Pure mapping from a social post (the social module's socialFeed.get) to a `bai-dang` note for YouTube or
// Instagram: path, frontmatter written at creation, the `so_do` list (one entry per milestone) and the managed
// block. YouTube has no reach: its entries never carry `reach` or `er` (ER is "không biết", never a number).
import type { SocialPost, SocialSnapshot } from '../../_lib/social-feed.js';
import { BLOCK_NAME, MILESTONE_LABELS, MILESTONE_ORDER, NOTE_DIR, localDate, localIso, slugify, wordCount, type SoDoEntry } from './note-format.js';

export const SOCIAL_LABEL: Record<string, string> = { youtube: 'YouTube', instagram: 'Instagram' };

/** Social post format → `dinh_dang` of the note schema. */
const FORMAT_TO_DINH_DANG: Record<string, string> = { reel: 'video-ngan', video: 'video', image: 'anh', carousel: 'album' };

export function socialTitleOf(p: Pick<SocialPost, 'title' | 'caption' | 'externalId' | 'platform'>): string {
  const t = p.title.trim() || p.caption.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || '';
  if (!t) return `${SOCIAL_LABEL[p.platform] ?? p.platform} ${p.externalId}`;
  return t.length > 90 ? `${t.slice(0, 87).trimEnd()}…` : t;
}

/** `noi-dung/bai/<date>-<platform>-<slug>.md`; `withId` adds the platform id when the name is taken. */
export function socialNotePath(p: SocialPost, tz: string, withId = false): string {
  const slug = slugify(socialTitleOf(p), 44) || 'bai';
  const id = slugify(p.externalId, 24) || 'x';
  return `${NOTE_DIR}/${localDate(p.publishedAt, tz)}-${p.platform}-${slug}${withId ? `-${id}` : ''}.md`;
}

const round = (n: number, dp: number) => Math.round((n + Number.EPSILON) * 10 ** dp) / 10 ** dp;

/** One `so_do` entry: only the values the platform returned. No reach and no ER on YouTube. */
export function socialSoDoEntry(platform: string, s: SocialSnapshot, tz: string): SoDoEntry {
  const e: SoDoEntry = { moc: s.milestone, luc_do: localIso(s.capturedAt, tz) };
  const put = (key: string, v: number | null | undefined, dp = 0) => {
    if (v !== null && v !== undefined && Number.isFinite(v)) e[key] = dp ? round(v, dp) : Math.round(v);
  };
  put('luot_xem', s.views);
  put('thich', s.likes);
  put('binh_luan', s.comments);
  put('chia_se', s.shares);
  put('luu', s.saves);
  if (platform !== 'youtube') {
    put('reach', s.reach);
    put('er', s.er, 2);
  }
  return e;
}

const MACHINE_KEYS = new Set(['moc', 'luc_do', 'luot_xem', 'thich', 'binh_luan', 'chia_se', 'luu', 'reach', 'er']);
const orderOf = (moc: string) => {
  const i = MILESTONE_ORDER.indexOf(moc);
  return i === -1 ? MILESTONE_ORDER.length : i;
};

/** Like mergeSoDo for Facebook: measured milestones replaced, owner keys and other milestones kept. */
export function mergeSocialSoDo(platform: string, existing: unknown, snapshots: readonly SocialSnapshot[], tz: string): SoDoEntry[] {
  const byMoc = new Map<string, SoDoEntry>();
  const kept: SoDoEntry[] = [];
  if (Array.isArray(existing)) {
    for (const e of existing) {
      if (e && typeof e === 'object' && typeof (e as { moc?: unknown }).moc === 'string') byMoc.set((e as SoDoEntry).moc, e as SoDoEntry);
      else kept.push(e as SoDoEntry);
    }
  }
  for (const s of snapshots) {
    const owner = Object.entries(byMoc.get(s.milestone) ?? {}).filter(([k]) => !MACHINE_KEYS.has(k));
    byMoc.set(s.milestone, { ...socialSoDoEntry(platform, s, tz), ...Object.fromEntries(owner) });
  }
  return [...[...byMoc.values()].sort((a, b) => orderOf(a.moc) - orderOf(b.moc)), ...kept];
}

export function socialInitialData(p: SocialPost, tz: string, soDo: SoDoEntry[], measured: string[]): Record<string, unknown> {
  const dinhDang = FORMAT_TO_DINH_DANG[p.format];
  const data: Record<string, unknown> = {
    loai: 'bai-dang',
    id: p.externalId,
    nen_tang: p.platform,
    kenh: p.account || undefined,
    tieu_de: socialTitleOf(p),
    dinh_dang: dinhDang,
    do_dai: p.durationS !== null && p.durationS > 0 ? p.durationS : undefined,
    so_chu: p.caption.trim() ? wordCount(p.caption) : undefined,
    dang_luc: localIso(p.publishedAt, tz),
    ma_bai: p.externalId,
    link: p.permalink || undefined,
    so_do: soDo,
    moc_da_do: measured,
  };
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
}

const fmtInt = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('vi-VN') : '—');
const fmtPct = (v: unknown) => (typeof v === 'number' ? `${v.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%` : '—');
const fmtWhen = (v: unknown) => (typeof v === 'string' ? v.replace('T', ' ').slice(0, 16) : '—');

/** Text of the managed block. YouTube's reach and ER columns say "không biết": the platform has no reach. */
export function socialBlockMarkdown(platform: string, soDo: readonly SoDoEntry[]): string {
  const label = SOCIAL_LABEL[platform] ?? platform;
  const rows = soDo.filter((e) => e && typeof e.moc === 'string');
  if (!rows.length) return '_Chưa có số đo. Máy tự đo ở các mốc 1 giờ, 6 giờ, 24 giờ, 3 ngày, 7 ngày và 28 ngày._\n';
  const yt = platform === 'youtube';
  const lines = [
    '| Mốc | Lúc đo | Lượt xem | Thích | Bình luận | Reach | ER |',
    '|---|---|---:|---:|---:|---:|---:|',
    ...rows.map((e) => `| ${MILESTONE_LABELS[e.moc] ?? e.moc} | ${fmtWhen(e.luc_do)} | ${fmtInt(e.luot_xem)} | ${fmtInt(e.thich)} | ${fmtInt(e.binh_luan)} | ${yt ? 'không biết' : fmtInt(e.reach)} | ${yt ? 'không biết' : fmtPct(e.er)} |`),
  ];
  const tail = yt
    ? '_Máy ghi từ số công khai của YouTube. YouTube không có reach nên không có ER; ô "—" là YouTube không trả số đó._'
    : `_Máy ghi từ số liệu ${label}; ER = (thích + bình luận + chia sẻ) ÷ reach. Ô "—" là ${label} không trả số đó._`;
  return `${lines.join('\n')}\n\n${tail}\n`;
}

export function socialInitialBody(p: SocialPost, soDo: readonly SoDoEntry[]): string {
  const caption = p.caption.trim();
  const out = [`# ${socialTitleOf(p)}`, ''];
  if (caption) out.push(caption, '');
  out.push('## Ghi chú', '', '', '## Số đo theo mốc', '', `<!-- aios:begin ${BLOCK_NAME} -->`, socialBlockMarkdown(p.platform, soDo).replace(/\n$/, ''), `<!-- aios:end ${BLOCK_NAME} -->`, '');
  return out.join('\n');
}
