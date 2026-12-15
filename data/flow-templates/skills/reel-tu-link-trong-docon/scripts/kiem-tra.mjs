// Xem trạng thái, giờ và link từng kênh của reel (chỉ đọc). Dashboard tự đăng kênh đến hạn; chạy lại sau 1–2 phút.
//   node ~/.claude/skills/reel-tu-link-trong-docon/scripts/kiem-tra.mjs <dự án | postId…>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.env.FREEDOM_OS ?? path.join(os.homedir(), 'Github/freedom_os');
const a = process.argv.slice(2);
const f = path.join(a[0] ?? '', 'work/dang.json');
const ids = fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, 'utf-8')).kenh ?? []).map((k) => k.postId) : a;
if (!ids.length || !ids.every((x) => /^[0-9a-f-]{36}$/.test(x))) { console.error('Cần thư mục dự án đã đăng hoặc postId.'); process.exit(2); }
const rows = execFileSync('sqlite3', ['-readonly', '-json', path.join(root, 'store/claudeclaw.db'),
  `select post_id, platform, status, datetime(coalesce(published_at, next_attempt_at),'unixepoch','+7 hours') as gio_vn, permalink, error from kol_post_targets where post_id in (${ids.map((x) => `'${x}'`).join(',')})`], { encoding: 'utf-8' });
console.log(rows || '[]');
