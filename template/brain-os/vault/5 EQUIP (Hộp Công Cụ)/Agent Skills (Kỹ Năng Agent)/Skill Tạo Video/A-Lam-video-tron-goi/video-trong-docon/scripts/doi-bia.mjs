// Đặt + kiểm thumbnail trên từng kênh sau khi đăng (video Trọng Docon bắt buộc có bìa, anh Tony chốt 01/12).
//   cd ~/Github/freedom_os && node ~/.claude/skills/video-trong-docon/scripts/doi-bia.mjs <dự án> [--chi facebook|instagram|youtube]
// Đọc work/dang.json (postId, permalink từng kênh) + vi/thumbnail.png.
// - Facebook: KOL Studio không gửi bìa khi đăng → đặt bằng FACEBOOK_SET_VIDEO_THUMBNAIL (is_preferred) rồi đọc lại.
// - Instagram: bìa đi kèm lúc đăng (cover_url) → chỉ kiểm thumbnail_url.
// - YouTube: bìa đi kèm lúc đăng; nếu hết quota/lỗi thì gọi lại YOUTUBE_UPDATE_THUMBNAIL với link bìa đã ký.
// Ghi kết quả vào work/dang.json (trường "bia" từng kênh). Chạy lại được nhiều lần.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.env.FREEDOM_OS ?? path.join(os.homedir(), 'Github/freedom_os');
const D = (p) => import(path.join(root, 'dist', p));
(await D('db.js')).initDatabase();
const { kolDb } = await D('kol/core.js');
const { execTargetOf } = await D('kol/accounts.js');
const { executeTool } = await D('kol/composio-exec.js');
const { coverUrlOf } = await D('kol/cover.js');
const { getComposio } = await D('fbstudio/composio.js');
const up = await D('fbstudio/composio-upload.js');
const { readComposioKey } = await D('composio-credentials.js');
const { STORE_DIR } = await D('config.js');

const args = process.argv.slice(2);
const dir = path.resolve(args[0] ?? '');
const chi = args.includes('--chi') ? args[args.indexOf('--chi') + 1] : null;
const f = path.join(dir, 'work/dang.json');
const dang = JSON.parse(fs.readFileSync(f, 'utf-8'));
const thumb = path.join(dir, 'vi/thumbnail.png');
if (!fs.existsSync(thumb)) { console.error('DỪNG: thiếu vi/thumbnail.png'); process.exit(1); }
const now = () => Math.floor(Date.now() / 1000);
const accOf = (postId) => kolDb().prepare(
  'SELECT a.* FROM kol_post_targets t JOIN kol_accounts a ON a.id = t.account_id WHERE t.post_id = ?').get(postId);
const vn = () => new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

async function facebook(k, acc) {
  const vid = (k.permalink.match(/videos\/(\d+)/) ?? k.permalink.match(/reel\/(\d+)/) ?? [])[1];
  if (!vid) return `chưa có video id trong permalink ${k.permalink}`;
  const media = path.join(STORE_DIR, 'fbstudio/media');
  const jpg = path.join(media, 'bia-trongdocon', `${path.basename(dir)}.jpg`);
  fs.mkdirSync(path.dirname(jpg), { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', thumb, '-q:v', '2', jpg]); // FB nhận JPG, file phải nằm trong store/fbstudio/media
  const key = readComposioKey();
  const staged = await up.prestageFileArgs('FACEBOOK_SET_VIDEO_THUMBNAIL', { source: jpg }, {
    getSchema: async () => ({ type: 'object', properties: { source: { file_uploadable: true } } }),
    presign: (req) => up.presignWithApiKey(key, req), put: up.putFileStream, allowedDirs: [media] });
  const ex = (slug, a) => getComposio().tools.execute(slug, {
    userId: acc.entity_id, connectedAccountId: acc.connection_id, dangerouslySkipVersionCheck: true, arguments: a });
  const r = await ex('FACEBOOK_SET_VIDEO_THUMBNAIL', { page_id: acc.external_id || undefined, video_id: vid, ...staged, is_preferred: true });
  if (!r.successful) return `LỖI đặt bìa: ${JSON.stringify(r.error).slice(0, 200)}`;
  const l = await ex('FACEBOOK_LIST_VIDEO_THUMBNAILS', { video_id: vid });
  const pref = (l.data?.data ?? []).find((x) => x.is_preferred);
  return pref ? `đã đặt + đọc lại is_preferred (${vn()}) · ${pref.uri}` : 'đã gửi nhưng chưa thấy bìa is_preferred, kiểm lại sau 1–2 phút';
}

async function instagram(k, acc) {
  const id = kolDb().prepare('SELECT external_id FROM kol_post_targets WHERE post_id = ?').get(k.postId)?.external_id;
  if (!id) return 'chưa có media id';
  const r = await executeTool('INSTAGRAM_GET_IG_MEDIA', { ig_media_id: id, media_id: id, fields: 'id,thumbnail_url,permalink' }, execTargetOf(acc));
  const u = JSON.stringify(r).match(/"thumbnail_url":"([^"]+)"/)?.[1];
  return u ? `có bìa (${vn()}) · mở thumbnail_url để so với vi/thumbnail.png` : 'KHÔNG thấy thumbnail_url: anh đổi tay trong app Instagram';
}

async function youtube(k, acc) {
  const videoId = (k.permalink.match(/shorts\/([\w-]+)/) ?? k.permalink.match(/v=([\w-]+)/) ?? [])[1];
  const url = coverUrlOf(k.postId, now());
  if (!videoId || !url) return 'thiếu videoId hoặc file bìa trong docs/crew/research/bia-reel-trong-docon/';
  try {
    await executeTool('YOUTUBE_UPDATE_THUMBNAIL', { videoId, thumbnailUrl: url }, execTargetOf(acc));
    return `đã đặt (${vn()})`;
  } catch (e) {
    return `LỖI: ${String(e.message ?? e).slice(0, 160)} · hết quota thì hẹn chạy lại sau 15:00 giờ VN (quota YouTube reset ~15:00 VN)`;
  }
}

const H = { facebook, instagram, youtube };
for (const k of dang.kenh ?? []) {
  if (chi && k.platform !== chi) continue;
  if (!H[k.platform] || !k.postId) continue;
  if (!k.permalink) k.permalink = kolDb().prepare('SELECT permalink FROM kol_post_targets WHERE post_id = ?').get(k.postId)?.permalink ?? '';
  try { k.bia = await H[k.platform](k, accOf(k.postId)); } catch (e) { k.bia = `LỖI: ${String(e.message ?? e).slice(0, 200)}`; }
  console.log(k.platform.padEnd(10), k.bia);
}
fs.writeFileSync(f, JSON.stringify(dang, null, 1));
process.exit(0);
