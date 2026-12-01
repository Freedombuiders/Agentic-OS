// Mock of /api/m/dream/* for the UI preview (?mock=1): channels with the daily scan's state, the scan panel, the
// outliers it picked and their analyses. Illustrative numbers only.
import * as d from './data';

type Handler = (params: string[], q: URLSearchParams, body: any) => unknown;
export const dreamMockRoutes: Array<[string, string, Handler]> = [];
const on = (m: string, p: string, fn: Handler) => dreamMockRoutes.push([m, p, fn]);

const H = 3_600_000;
const DAY = 24 * H;
const now = () => Date.parse(d.NOW());
const iso = (ms: number) => new Date(ms + 7 * H).toISOString().slice(0, 10);

const settings = { enabled: true, budgetUsd: 20, reserveUsd: 0.5, threshold: 3, hour: 6, timezone: 'Asia/Ho_Chi_Minh' };

const ch = (id: string, handle: string, platform: string, why: string, o: Record<string, unknown> = {}) => ({
  id, platform, url: platform === 'youtube' ? `https://www.youtube.com/@${handle}` : `https://www.${platform}.com/@${handle}`, handle, why, folder_id: 'ban-hang',
  note_path: `dream-100/kenh/${handle}.md`, created_at: now() - 20 * DAY, videos: 1, status: 'active', source: platform === 'youtube' ? 'rss' : 'apify', last_error: null,
  fail_days: 0, last_scan_at: now() - 3 * H, median_views: 40_000, tracked: 18, outliers: 0, perWeek: 4, ...o,
});

const channels = [
  ch('ch_1', 'bepnhamoc', 'tiktok', 'Video hướng dẫn ngắn, mở đầu bằng câu hỏi', { median_views: 66_000, outliers: 2, perWeek: 6, videos: 2 }),
  ch('ch_2', 'thetealab', 'youtube', 'Giải thích lỗi sai khi pha trà', { median_views: 46_000, outliers: 1, perWeek: 3 }),
  ch('ch_3', 'traviet.moingay', 'facebook', 'Kể chuyện hậu trường làm nghề', { median_views: 29_000, outliers: 1, perWeek: 4 }),
  ch('ch_4', 'quannhovenho', 'instagram', 'Bài quà tặng, video ngắn sản phẩm', { median_views: 18_000, perWeek: 5 }),
  ch('ch_5', 'chuyentrachuyendoi', 'youtube', 'Video dài, cách giữ người xem', { median_views: null, tracked: 4, perWeek: 1 }),
  ch('ch_6', 'kechuyennghe', 'tiktok', 'Mở đầu bằng một câu chuyện', { median_views: 230_000, perWeek: 7 }),
  ch('ch_7', 'shopquaque', 'facebook', 'Cách bán sỉ qua bài đăng', { status: 'error', fail_days: 3, last_error: 'Trang yêu cầu đăng nhập, Apify không đọc được.', median_views: 38_000 }),
  ch('ch_8', 'matchadaily', 'instagram', 'Bố cục khung hình', { status: 'paused', median_views: 120_000 }),
];

const today = iso(now());
const run = (day: string, o: Record<string, unknown> = {}) => ({
  day, trigger: 'schedule', status: 'ok', channels: 7, scanned: 6, failed: 1, skipped: 0, new_videos: 21, outliers: 3, cost_usd: 1.62, cost_unknown: 1,
  log: 'shopquaque: Trang yêu cầu đăng nhập, Apify không đọc được.\n1 lượt chạy Apify không báo chi phí: đã tính bằng số tiền giữ trước.\nLỗi 3 ngày liền nên tạm ngừng quét: shopquaque.',
  started_at: now() - 3 * H, finished_at: now() - 3 * H + 18 * 60_000, ...o,
});
const runs = [run(today), run(iso(now() - DAY), { outliers: 1, failed: 0, scanned: 7, cost_usd: 1.4, cost_unknown: 0, log: null }), run(iso(now() - 2 * DAY), { outliers: 2, failed: 0, scanned: 7, cost_usd: 1.5, cost_unknown: 0, log: null })];

const video = (id: string, chId: string, o: Record<string, unknown>) => ({
  id, channel_id: chId, channel_handle: channels.find((c) => c.id === chId)!.handle, url: `https://example.invalid/${id}`, folder_id: 'ban-hang', status: 'done', step: null, reason: null,
  platform: channels.find((c) => c.id === chId)!.platform, title: null, uploader: null, views: 0, likes: 0, comments: 0, captured_at: now() - 2 * H, duration_s: 31,
  cuts: 7, cuts_per_min: 14, cuts_first3s: 3, longest_scene_s: 4.2, has_subtitles: 1, used_frames: 0, mo_dau: 'cau-hoi', cau_truc: 'huong-dan-buoc', keu_goi: 'xem-tiep', giay_keu_goi: 28,
  label_note: null, note_path: `dream-100/video/${today}-${channels.find((c) => c.id === chId)!.handle}-${id}.md`, created_at: now() - 3 * H, ...o,
});
const videos = [
  video('vd_1', 'ch_1', { title: 'Pha trà lạnh 3 bước', views: 412_000, likes: 15_300, comments: 210 }),
  video('vd_2', 'ch_2', { title: 'Vì sao trà của bạn bị chát', views: 188_000, likes: 9_100, comments: 340, duration_s: 44, cuts_per_min: 9, mo_dau: 'chi-loi-sai', cau_truc: 'van-de-giai-phap', keu_goi: 'binh-luan', giay_keu_goi: 40 }),
  video('vd_3', 'ch_3', { title: 'Một ngày ở xưởng trà', views: 96_000, likes: 3_000, comments: 88, duration_s: 80, cuts_per_min: 6, has_subtitles: 0, mo_dau: null, cau_truc: null, keu_goi: null, giay_keu_goi: null, label_note: 'Thiếu dữ liệu: video không có phụ đề tự động, nên không gắn nhãn (không đoán từ vài khung hình đầu).' }),
  video('vd_4', 'ch_1', { status: 'running', step: 'gan-nhan', title: 'Ủ lạnh qua đêm có ngon hơn?', views: 250_000, likes: 8_000, comments: 120, cuts_per_min: 12, mo_dau: null, cau_truc: null, keu_goi: null, giay_keu_goi: null, note_path: null }),
];
const outlier = (id: string, chId: string, vd: string, title: string, views: number, median: number, ageH: number, status: string, day = today) => ({
  id, channel_id: chId, channel_handle: channels.find((c) => c.id === chId)!.handle, platform: channels.find((c) => c.id === chId)!.platform, url: `https://example.invalid/${id}`, title,
  posted_at: now() - ageH * H, views, likes: 0, comments: 0, shares: 0, captured_at: now() - 3 * H, age_h: ageH, ratio: Math.round((views / median) * 10) / 10, median_views: median,
  age_bucket: ageH < 96 ? '2-4d' : '4-10d', age_label: ageH < 96 ? '2–4 ngày tuổi' : '4–10 ngày tuổi', picked_day: day, analysis_id: vd, analysis_status: status,
});
const outliers = [
  outlier('tv_1', 'ch_1', 'vd_1', 'Pha trà lạnh 3 bước', 412_000, 66_000, 130, 'done'),
  outlier('tv_4', 'ch_1', 'vd_4', 'Ủ lạnh qua đêm có ngon hơn?', 250_000, 61_000, 80, 'running'),
  outlier('tv_2', 'ch_2', 'vd_2', 'Vì sao trà của bạn bị chát', 188_000, 46_000, 150, 'done', iso(now() - DAY)),
  outlier('tv_3', 'ch_3', 'vd_3', 'Một ngày ở xưởng trà', 96_000, 29_000, 110, 'done', iso(now() - 2 * DAY)),
];

on('GET', '/m/dream/overview', () => ({
  folder: 'ban-hang', folderError: null, channels: channels.length, maxChannels: 100,
  agent: { id: 'bot-tro-ly', name: 'Trợ lý', images: false }, agents: [{ id: 'bot-tro-ly', name: 'Trợ lý', images: false }],
  tools: [{ tool: 'yt-dlp', path: '/opt/homebrew/bin/yt-dlp' }, { tool: 'ffmpeg', path: '/opt/homebrew/bin/ffmpeg' }, { tool: 'ffprobe', path: '/opt/homebrew/bin/ffprobe' }],
}));
on('GET', '/m/dream/channels', () => ({ items: channels, max: 100 }));
on('GET', '/m/dream/scan', () => ({
  settings, today, running: false, run: runs[0], runs,
  apify: { tokens: 2, spentUsd: 8.4 },
  spend: { month: today.slice(0, 7), totalUsd: 14.7, lines: [{ provider: 'apify', module: 'dream', usd: 8.4, runs: 120 }, { provider: 'apify', module: 'radar', usd: 6.3, runs: 41 }], unknown: 3, open: 0, runs: 161 },
  channels: { active: 6, paused: 1, error: 1, needApify: 5 },
}));
on('PUT', '/m/dream/scan/settings', (_p, _q, b) => {
  Object.assign(settings, Object.fromEntries(Object.entries(b ?? {}).filter(([k]) => k in settings)));
  return { ok: true, settings };
});
on('POST', '/m/dream/scan/run', () => {
  throw Object.assign(new Error('Hôm nay đã quét. Mỗi ngày chỉ quét một lượt; muốn xem một kênh ngay thì bấm "Thử kênh này".'), { status: 409 });
});
on('POST', '/m/dream/channels/:id/test', ([id]) => ({ channelId: id, ok: true, source: 'apify', added: 0, updated: 3, error: null, charge: { chargedUsd: 0.04, known: true }, videos: [{ title: 'Video mới nhất', url: '', views: 12_400, ageH: 20 }] }));
on('POST', '/m/dream/channels/:id/status', ([id], _q, b) => {
  const c = channels.find((x) => x.id === id)!;
  Object.assign(c, { status: b.status, fail_days: b.status === 'active' ? 0 : c.fail_days });
  return c;
});
on('GET', '/m/dream/videos', () => ({ items: videos }));
on('GET', '/m/dream/outliers', () => ({ items: outliers }));
on('GET', '/m/dream/formulas', () => ({ folder: 'ban-hang', formulas: [], proposals: [], options: { moDau: [], cauTruc: [] } }));
on('GET', '/m/dream/ideas', () => ({ day: today, today, run: null, items: [], history: { suggested: 0, given: 0, rejected: 0, later: 0 } }));
