// [BW] Dữ liệu thật cho các màn trực quan Bluewind: Thư viện video sản xuất, Radar đối thủ (đọc Dream 100), KOL AI,
// hàng chờ "kịch bản làm lại" (bot đề xuất mỗi sáng → chủ duyệt → bot sản xuất). Tất cả là file trong data/ để bot
// (có quyền đọc/ghi thư mục) và AIOS dùng chung, không cần migration:
//   data/videos/**/meta.json            mỗi video thành phẩm một file (bot ghi qua MCP bluewind_thu_vien_them)
//   data/brain-os/6 BUSINESS BRAIN (Não Công Ty)/05 Marketing & Nội dung/45 KOL AI/<id>/kol.json  hồ sơ KOL AI + ảnh tham chiếu cùng thư mục
//   data/bluewind/remakes.json          kịch bản làm lại đề xuất từ video thắng của đối thủ
import fs from 'node:fs';
import { BRAIN_AREAS, BRAIN_PATHS } from '@aios/shared';
import path from 'node:path';
import crypto from 'node:crypto';
import type { ServerContext } from '../context.js';
import { getDreamService } from '../dream/service.js';

export const KOL_DIR = path.join('brain-os', BRAIN_PATHS.kol);
const MEDIA_ROOTS = ['videos', KOL_DIR, path.join('brain-os', BRAIN_AREAS.brand), path.join('bluewind', 'thumbs')];

export class ShowcaseError extends Error {
  constructor(message: string, public status: 400 | 404 | 409 = 400) { super(message); }
}

const readJson = <T>(file: string): T | null => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; } catch { return null; }
};
const rel = (ctx: ServerContext, abs: string) => path.relative(ctx.dataDir, abs).split(path.sep).join('/');

// ---------- Thư viện video ----------

export interface LibrarySource { title?: string; url?: string; channel?: string; views?: number | null; platform?: string }
export interface LibraryMeta {
  id?: string;
  title: string;
  concept?: string;
  conceptGroup?: string; // nhóm concept để Thư viện gom video, vd "Skit hài", "Phối đồ"
  date?: string; // YYYY-MM-DD ngày làm xong
  batch?: string; // vd "10 reels làm lại 12/2026"
  product?: string;
  color?: string;
  durationS?: number;
  file: string; // đường dẫn file mp4 có phụ đề, tương đối với thư mục chứa meta.json
  fileNosub?: string;
  srt?: string;
  poster?: string;
  hook?: string;
  source?: LibrarySource | null;
  credits?: number | null;
  kol?: string | null;
  qc?: string;
  team?: string[];
  tags?: string[];
  status?: 'cho-duyet' | 'da-duyet' | 'da-dang';
}
export interface LibraryItem extends Omit<LibraryMeta, 'file' | 'fileNosub' | 'srt' | 'poster'> {
  id: string;
  folder: string;
  file: string; // đường dẫn trong data/ (dùng cho /media)
  fileNosub: string | null;
  srt: string | null;
  poster: string | null;
  updatedAt: number;
}

function findMetaFiles(dir: string, depth: number, out: string[]) {
  let entries: fs.Dirent[];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name.startsWith('_') || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isFile() && (e.name === 'meta.json' || e.name.endsWith('.meta.json'))) out.push(p);
    else if (e.isDirectory() && depth > 0) findMetaFiles(p, depth - 1, out);
  }
}

export function listLibrary(ctx: ServerContext): LibraryItem[] {
  const files: string[] = [];
  findMetaFiles(path.join(ctx.dataDir, 'videos'), 3, files);
  const items: LibraryItem[] = [];
  for (const f of files) {
    const m = readJson<LibraryMeta>(f);
    if (!m?.file || !m.title) continue;
    const dir = path.dirname(f);
    const abs = (p?: string) => (p ? path.resolve(dir, p) : null);
    const video = abs(m.file)!;
    if (!fs.existsSync(video)) continue;
    const opt = (p?: string) => { const a = abs(p); return a && fs.existsSync(a) ? rel(ctx, a) : null; };
    const { file: _f, fileNosub: _n, srt: _s, poster: _p, ...rest } = m;
    items.push({
      ...rest,
      id: m.id || rel(ctx, video).replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase(),
      folder: rel(ctx, dir),
      file: rel(ctx, video),
      fileNosub: opt(m.fileNosub),
      srt: opt(m.srt),
      poster: opt(m.poster),
      updatedAt: fs.statSync(f).mtimeMs,
    });
  }
  return items.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.id.localeCompare(b.id));
}

/** Bot ghi một video thành phẩm vào thư viện: tạo/ghi đè <tên video>.meta.json cạnh file (một thư mục chứa được nhiều video). */
export function addToLibrary(ctx: ServerContext, input: Omit<LibraryMeta, 'file'> & { fileAbs: string }): LibraryItem {
  const video = path.resolve(input.fileAbs);
  const videosRoot = path.join(ctx.dataDir, 'videos');
  if (!video.startsWith(videosRoot + path.sep)) throw new ShowcaseError('File phải nằm trong data/videos/.');
  if (!fs.existsSync(video)) throw new ShowcaseError(`Không thấy file ${input.fileAbs}.`, 404);
  const dir = path.dirname(video);
  const { fileAbs: _abs, ...meta } = input;
  const toRel = (p?: string) => (p ? path.relative(dir, path.isAbsolute(p) ? p : path.resolve(dir, p)).split(path.sep).join('/') : undefined);
  const out: LibraryMeta = { ...meta, file: path.basename(video), fileNosub: toRel(meta.fileNosub), srt: toRel(meta.srt), poster: toRel(meta.poster) };
  fs.writeFileSync(path.join(dir, `${path.basename(video, path.extname(video))}.meta.json`), JSON.stringify(out, null, 2));
  const item = listLibrary(ctx).find((i) => i.file === rel(ctx, video));
  if (!item) throw new ShowcaseError('Đã ghi meta.json nhưng không đọc lại được.');
  return item;
}

// ---------- Media (stream có Range) ----------

const TYPES: Record<string, string> = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.srt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' };

export function resolveMedia(ctx: ServerContext, p: string): { abs: string; size: number; contentType: string } {
  const abs = path.resolve(ctx.dataDir, p);
  const ok = MEDIA_ROOTS.some((r) => abs.startsWith(path.join(ctx.dataDir, r) + path.sep));
  const type = TYPES[path.extname(abs).toLowerCase()];
  if (!ok || !type || !fs.existsSync(abs)) throw new ShowcaseError('Không thấy file.', 404);
  return { abs, size: fs.statSync(abs).size, contentType: type };
}

// ---------- KOL AI ----------

export interface KolImage { file: string; label: string; desc?: string }
export interface KolProfile {
  id: string;
  name: string;
  nickname?: string;
  tagline?: string;
  age?: number;
  height?: string;
  city?: string;
  job?: string;
  zodiac?: string;
  bio?: string;
  personality?: string[];
  style?: string;
  voice?: string;
  catchphrases?: string[];
  contentPillars?: string[];
  do?: string[];
  dont?: string[];
  palette?: string[];
  appearanceLock?: string; // khối mô tả khoá gương mặt, chép nguyên văn vào prompt
  portrait?: string;
  angles?: KolImage[];
  outfits?: KolImage[];
  scenes?: KolImage[];
  poses?: KolImage[];
  videos?: string[]; // id trong thư viện video
  status?: 'nhap' | 'san-sang';
  createdAt?: string;
  folder?: string;
  /** Danh sách ảnh dự kiến (kể cả ảnh chưa tạo xong) để giao diện hiện ô "đang tạo". */
  planned?: { angles: KolImage[]; outfits: KolImage[]; scenes: KolImage[]; poses: KolImage[] };
}

export function listKols(ctx: ServerContext): KolProfile[] {
  const root = path.join(ctx.dataDir, KOL_DIR);
  let dirs: string[] = [];
  try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
  const out: KolProfile[] = [];
  for (const d of dirs) {
    const dir = path.join(root, d);
    const k = readJson<KolProfile>(path.join(dir, 'kol.json'));
    if (!k?.name) continue;
    const img = (f?: string) => (f && fs.existsSync(path.join(dir, f)) ? rel(ctx, path.join(dir, f)) : undefined);
    const imgs = (list?: KolImage[]) => (list ?? []).map((x) => ({ ...x, file: img(x.file) })).filter((x): x is KolImage => !!x.file);
    out.push({ ...k, id: k.id || d, folder: rel(ctx, dir), portrait: img(k.portrait), angles: imgs(k.angles), outfits: imgs(k.outfits), scenes: imgs(k.scenes), poses: imgs(k.poses), planned: { angles: k.angles ?? [], outfits: k.outfits ?? [], scenes: k.scenes ?? [], poses: k.poses ?? [] } });
  }
  return out.sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
}

// ---------- Kịch bản làm lại (hàng chờ duyệt) ----------

export const REMAKE_STATUSES = ['de-xuat', 'da-duyet', 'dang-san-xuat', 'xong', 'bo'] as const;
export type RemakeStatus = (typeof REMAKE_STATUSES)[number];
export interface Remake {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: RemakeStatus;
  source: { videoId?: string; url: string; title: string; channel: string; platform?: string; views?: number | null; ratio?: number | null; thumbnail?: string | null };
  whyWin: string;
  concept: string;
  hook: string;
  script: string;
  kol?: string | null;
  durationS?: number | null;
  scores?: { viral?: number; conversion?: number } | null;
  libraryId?: string | null;
  note?: string;
  by?: string;
}

const remakesFile = (ctx: ServerContext) => path.join(ctx.dataDir, 'bluewind', 'remakes.json');
export function listRemakes(ctx: ServerContext): Remake[] {
  return (readJson<{ remakes: Remake[] }>(remakesFile(ctx))?.remakes ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
function saveRemakes(ctx: ServerContext, list: Remake[]) {
  const f = remakesFile(ctx);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ remakes: list }, null, 2));
  fs.renameSync(tmp, f);
}
export function proposeRemake(ctx: ServerContext, input: Omit<Remake, 'id' | 'createdAt' | 'updatedAt' | 'status'>): Remake {
  const list = listRemakes(ctx);
  if (list.some((r) => r.source.url === input.source.url && r.status !== 'bo')) throw new ShowcaseError('Video nguồn này đã có kịch bản làm lại.', 409);
  const now = new Date().toISOString();
  const r: Remake = { ...input, id: crypto.randomBytes(5).toString('hex'), createdAt: now, updatedAt: now, status: 'de-xuat' };
  saveRemakes(ctx, [r, ...list]);
  return r;
}
export function updateRemake(ctx: ServerContext, id: string, patch: Partial<Pick<Remake, 'status' | 'libraryId' | 'note' | 'script' | 'hook' | 'kol'>>): Remake {
  const list = listRemakes(ctx);
  const i = list.findIndex((r) => r.id === id);
  if (i < 0) throw new ShowcaseError('Không thấy kịch bản này.', 404);
  const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  const next: Remake = { ...list[i]!, ...clean, updatedAt: new Date().toISOString() };
  list[i] = next;
  saveRemakes(ctx, list);
  return next;
}

// ---------- Radar (đọc Dream 100) ----------

export interface RadarChannel { id: string; platform: string; handle: string; name: string; url: string; group: string | null; followers: number | null; medianViews: number | null; lastScanAt: string | null; lastError: string | null; videos: number; outliers: number; bestRatio: number | null }
export interface RadarVideo { id: string; channelId: string; channelName: string; group: string | null; platform: string; title: string; url: string; thumb: string | null; thumbnail: string | null; postedAt: string | null; views: number | null; likes: number | null; comments: number | null; ratio: number | null; median: number | null; remakeId: string | null; remakeStatus: RemakeStatus | null }

const thumbKey = (url: string) => crypto.createHash('sha1').update(url).digest('hex').slice(0, 20);

export function radar(ctx: ServerContext, opts: { days?: number; limit?: number } = {}) {
  const days = opts.days ?? 45;
  const since = Date.now() - days * 86_400_000;
  const cols = (ctx.db.prepare("PRAGMA table_info(dream_channels)").all() as Array<{ name: string }>).map((c) => c.name);
  const has = (c: string) => cols.includes(c);
  const channels = ctx.db.prepare(`
    SELECT c.id, c.platform, c.handle, c.name, c.url, ${has('grp') ? 'c.grp' : 'NULL'} AS grp, ${has('followers') ? 'c.followers' : 'NULL'} AS followers,
           c.median_views AS medianViews, c.last_scan_at AS lastScanAt, c.last_error AS lastError,
           COUNT(v.id) AS videos, SUM(CASE WHEN v.ratio >= 3 THEN 1 ELSE 0 END) AS outliers, MAX(v.ratio) AS bestRatio
    FROM dream_channels c LEFT JOIN dream_videos v ON v.channel_id = c.id
    WHERE c.hidden = 0
    GROUP BY c.id ORDER BY bestRatio DESC NULLS LAST, c.name`).all() as Array<Omit<RadarChannel, 'group'> & { grp: string | null }>;
  const remakes = listRemakes(ctx);
  const byUrl = new Map(remakes.filter((r) => r.status !== 'bo').map((r) => [r.source.url, r]));
  const rows = ctx.db.prepare(`
    SELECT v.id, v.channel_id AS channelId, c.name AS channelName, ${has('grp') ? 'c.grp' : 'NULL'} AS grp, c.platform, v.title, v.url, v.thumbnail, v.posted_at AS postedAt,
           v.views, v.likes, v.comments, v.ratio, v.median
    FROM dream_videos v JOIN dream_channels c ON c.id = v.channel_id
    WHERE c.hidden = 0 AND (v.posted_at IS NULL OR v.posted_at >= ?)
    ORDER BY v.ratio DESC NULLS LAST, v.views DESC NULLS LAST LIMIT ?`).all(since, opts.limit ?? 80) as Array<Record<string, unknown>>;
  const videos: RadarVideo[] = rows.map((r) => {
    const rm = byUrl.get(r.url as string);
    const thumb = r.thumbnail as string | null;
    return {
      id: r.id as string, channelId: r.channelId as string, channelName: r.channelName as string, group: (r.grp as string | null) ?? null, platform: r.platform as string,
      title: r.title as string, url: r.url as string,
      // ảnh qua bộ lưu của Dream 100: tự lấy link mới khi link CDN đã hết hạn
      thumb: thumb ? `/api/dream/thumb?id=${encodeURIComponent(r.id as string)}` : null,
      thumbnail: thumb,
      postedAt: r.postedAt ? new Date(r.postedAt as number).toISOString() : null,
      views: (r.views as number | null) ?? null, likes: (r.likes as number | null) ?? null, comments: (r.comments as number | null) ?? null,
      ratio: (r.ratio as number | null) ?? null, median: (r.median as number | null) ?? null,
      remakeId: rm?.id ?? null, remakeStatus: rm?.status ?? null,
    };
  });
  const lastRun = ctx.db.prepare('SELECT id, trigger, started_at AS startedAt, finished_at AS finishedAt, status FROM dream_scan_runs ORDER BY id DESC LIMIT 1').get() ?? null;
  const schedule = getDreamService(ctx).getSchedule();
  return {
    channels: channels.map(({ grp, ...c }) => ({ ...c, group: grp, videos: Number(c.videos) || 0, outliers: Number(c.outliers) || 0 })),
    videos,
    lastRun,
    schedule,
    counts: {
      channels: channels.length,
      videos: (ctx.db.prepare('SELECT COUNT(*) AS n FROM dream_videos').get() as { n: number }).n,
      winners: videos.filter((v) => (v.ratio ?? 0) >= 3).length,
      remakes: remakes.filter((r) => r.status === 'de-xuat').length,
      approved: remakes.filter((r) => r.status === 'da-duyet' || r.status === 'dang-san-xuat').length,
      produced: listLibrary(ctx).length,
    },
  };
}

/** Ảnh bìa video đối thủ: link CDN TikTok/Facebook hết hạn sau vài giờ nên tải về một lần và giữ trong data/bluewind/thumbs. */
export async function cachedThumb(ctx: ServerContext, url: string, fetchImpl: typeof fetch = fetch): Promise<{ abs: string; size: number; contentType: string }> {
  if (!/^https:\/\//.test(url)) throw new ShowcaseError('Link ảnh không hợp lệ.');
  const known = ctx.db.prepare('SELECT 1 FROM dream_videos WHERE thumbnail = ? LIMIT 1').get(url);
  if (!known) throw new ShowcaseError('Ảnh không thuộc video nào trong Dream 100.', 404);
  const dir = path.join(ctx.dataDir, 'bluewind', 'thumbs');
  const file = path.join(dir, `${thumbKey(url)}.jpg`);
  if (!fs.existsSync(file)) {
    const res = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new ShowcaseError('Không tải được ảnh bìa.', 404);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return { abs: file, size: fs.statSync(file).size, contentType: 'image/jpeg' };
}

// ---------- Lịch hằng ngày trên GenBot ----------

const ROUTINE_KEY = 'bluewind.showcase.routines';
export interface ShowcaseRoutines { research?: string | null; produce?: string | null }
export function getRoutineIds(ctx: ServerContext): ShowcaseRoutines {
  try { return JSON.parse((ctx.db.prepare('SELECT value FROM settings WHERE key=?').get(ROUTINE_KEY) as { value: string } | undefined)?.value ?? '{}') as ShowcaseRoutines; } catch { return {}; }
}
export function setRoutineIds(ctx: ServerContext, v: ShowcaseRoutines) {
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(ROUTINE_KEY, JSON.stringify(v));
}
