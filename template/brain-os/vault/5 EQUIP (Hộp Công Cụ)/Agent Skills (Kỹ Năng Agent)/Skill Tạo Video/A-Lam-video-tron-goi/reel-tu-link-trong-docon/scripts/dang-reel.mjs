// Đăng reel lên mọi kênh của KOL (mặc định FB + IG + YouTube) qua KOL Studio. CHỈ chạy sau khi QC đạt.
//   cd ~/Github/freedom_os && node ~/.claude/skills/reel-tu-link-trong-docon/scripts/dang-reel.mjs <dự án> [--chi youtube]
// Đọc vi/dang.json (kol, video, title, pillar, hashtags, kenh) + vi/caption.md (bỏ dòng tiêu đề #).
// Chặn nếu qc.md thiếu "KẾT LUẬN QC: ĐẠT" hoặc đã đăng (work/dang.json).
// Mỗi kênh một bài riêng: kênh nào còn suất thì đăng ngay; kênh vướng luật (vd tối đa 2 bài/ngày, IG cách 180 phút)
// cũng đăng ngay: luật 30/11 của anh Tony là mọi kênh cùng lúc (script tạm bỏ giãn cách/trần rồi khôi phục).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = process.env.FREEDOM_OS ?? path.join(os.homedir(), 'Github/freedom_os');
const { initDatabase } = await import(path.join(root, 'dist/db.js'));
initDatabase();
const { kolDb } = await import(path.join(root, 'dist/kol/core.js'));
const { importAssetFromUpload } = await import(path.join(root, 'dist/kol/assets.js'));
const { createPost, approvePost, publishNowPost, cancelPost } = await import(path.join(root, 'dist/kol/posts.js'));

const args = process.argv.slice(2);
const dir = path.resolve(args[0] ?? '');
const chi = args.includes('--chi') ? args[args.indexOf('--chi') + 1] : null;
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'vi/dang.json'), 'utf-8'));
const qc = fs.existsSync(path.join(dir, 'qc.md')) ? fs.readFileSync(path.join(dir, 'qc.md'), 'utf-8') : '';
if (!/KẾT LUẬN QC:\s*ĐẠT/.test(qc)) { console.error('DỪNG: qc.md chưa ghi "KẾT LUẬN QC: ĐẠT". Chưa QC xong thì không đăng.'); process.exit(1); }
if (!fs.existsSync(path.join(dir, 'vi/thumbnail.png'))) { console.error('DỪNG: thiếu vi/thumbnail.png (video Trọng Docon bắt buộc có thumbnail).'); process.exit(1); }
const outFile = path.join(dir, 'work/dang.json');
if (fs.existsSync(outFile) && !chi) { console.error('DỪNG: dự án này đã đăng (work/dang.json). Dùng --chi <kênh> để đăng bù một kênh.'); process.exit(1); }

const persona = kolDb().prepare('SELECT id FROM kol_personas WHERE handle = ?').get(cfg.kol);
if (!persona) throw new Error(`Không có KOL "${cfg.kol}".`);
const platforms = chi ? [chi] : (cfg.kenh ?? ['facebook', 'instagram', 'youtube']);
const tatCa = kolDb().prepare(`SELECT id, platform, handle FROM kol_accounts WHERE persona_id = ? AND status = 'ACTIVE' AND enabled = 1 AND platform IN (${platforms.map(() => '?').join(',')})`).all(persona.id, ...platforms);
// Một persona có thể gắn nhiều tài khoản cùng nền tảng (vd Tony có cả YouTube @freedombuilders.official).
// Mỗi nền tảng chỉ đăng 1 tài khoản: theo cfg.handles[platform] nếu có, không thì tài khoản trùng handle KOL; còn mơ hồ thì dừng.
const accounts = [];
for (const pf of platforms) {
  const ds = tatCa.filter((a) => a.platform === pf);
  if (ds.length <= 1) { accounts.push(...ds); continue; }
  const muon = (cfg.handles?.[pf] ?? cfg.kol).replace(/^@/, '').toLowerCase();
  const chon = ds.filter((a) => (a.handle ?? '').replace(/^@/, '').toLowerCase() === muon);
  if (chon.length !== 1) { console.error(`DỪNG: KOL ${cfg.kol} có ${ds.length} tài khoản ${pf} (${ds.map((a) => a.handle).join(', ')}). Ghi "handles": {"${pf}": "<handle>"} trong vi/dang.json.`); process.exit(1); }
  accounts.push(chon[0]);
}
const lack = platforms.filter((p) => !accounts.some((a) => a.platform === p));
if (lack.length) console.error(`CẢNH BÁO: KOL ${cfg.kol} chưa nối kênh ${lack.join(', ')}, bỏ qua kênh đó.`);
if (!accounts.length) process.exit(1);

const video = path.join(dir, cfg.video);
const slug = path.basename(dir);
const tmp = path.join(os.tmpdir(), `${slug}-${Date.now()}.mp4`);
fs.copyFileSync(video, tmp); // importAssetFromUpload chuyển (move) file, nên đưa bản sao
const asset = await importAssetFromUpload(persona.id, tmp, { status: 'approved', fileName: `${cfg.title}.mp4`, tags: ['reel', slug] });
const caption = fs.readFileSync(path.join(dir, 'vi/caption.md'), 'utf-8').replace(/^# .*\n+/, '').trim();

const vn = (s) => new Date(s * 1000).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
function sangMai8h() { // 08:00 giờ VN ngày mai, tính bằng giây
  const d = new Date(Date.now() + 7 * 3600e3); d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(1, 0, 0, 0);
  return Math.floor(d.getTime() / 1000);
}
// Anh Tony chốt 30/11: bài hoàn thiện lên mọi kênh CÙNG LÚC. Tạm bỏ giãn cách và trần bài/ngày của các kênh này
// cho riêng bài này, đợi bộ đăng nhận bài (rời trạng thái scheduled) rồi khôi phục nguyên giá trị cũ.
const cuRules = accounts.map((a) => kolDb().prepare('SELECT id, min_gap_minutes g, max_posts_per_day m FROM kol_accounts WHERE id = ?').get(a.id));
const ketQua = [];
try {
  for (const r of cuRules) kolDb().prepare('UPDATE kol_accounts SET min_gap_minutes = 0, max_posts_per_day = 99 WHERE id = ?').run(r.id);
  for (const acc of accounts) {
    const p = createPost(persona.id, { title: cfg.title, pillar: cfg.pillar ?? 'Agentic OS', format: 'reel', caption, hashtags: cfg.hashtags ?? [], assetIds: [asset.id], accountIds: [acc.id] }, { status: 'review', source: 'owner' });
    // Thumbnail bắt buộc (anh Tony chốt 01/12): đặt bìa theo postId vào thư mục bìa trước khi đăng để IG/YouTube nhận cover.
    const bia = path.join(dir, 'vi/thumbnail.png');
    if (fs.existsSync(bia)) fs.copyFileSync(bia, path.join(process.cwd(), 'docs/crew/research/bia-reel-trong-docon', `${p.id}.png`));
    let r, ghiChu = 'đăng ngay';
    try { approvePost(p.id); r = publishNowPost(p.id); }
    catch (e) { cancelPost(p.id); ghiChu = `KHÔNG ĐĂNG ĐƯỢC: ${e.message}`; }
    ketQua.push({ platform: acc.platform, handle: acc.handle, postId: p.id, ghiChu, targets: (r?.targets ?? []).map((t) => ({ status: t.status, dueAt: t.dueAt ? vn(t.dueAt) : null, error: t.error ?? null })) });
  }
  const ids = ketQua.filter((k) => k.ghiChu === 'đăng ngay').map((k) => k.postId);
  for (let i = 0; i < 36 && ids.length; i++) { // tối đa ~3 phút
    const con = kolDb().prepare(`SELECT COUNT(*) n FROM kol_post_targets WHERE post_id IN (${ids.map(() => '?').join(',')}) AND status = 'scheduled'`).get(...ids).n;
    if (!con) break;
    await new Promise((res) => setTimeout(res, 5000));
  }
} finally {
  for (const r of cuRules) kolDb().prepare('UPDATE kol_accounts SET min_gap_minutes = ?, max_posts_per_day = ? WHERE id = ?').run(r.g, r.m, r.id);
}
fs.mkdirSync(path.dirname(outFile), { recursive: true });
const cu = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf-8')) : { kenh: [] };
const out = { at: new Date().toISOString(), assetId: asset.id, kenh: [...cu.kenh, ...ketQua] };
fs.writeFileSync(outFile, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
