#!/usr/bin/env node
// clip-youtube: đưa vào một hay nhiều link YouTube (kênh hoặc video lẻ) → mỗi video một file .md có transcript.
// Chạy bản Web Clipper tự sửa của Hoàng (~/Developer/GitHub/obsidian-clipper, nhánh channel-clip) trong Chrome for Testing chạy ẩn.
//
//   node clip.mjs <link> [<link> ...] [--dest <thư mục>] [--count] [--resume] [--name "<Tên kênh>"] [--file <tệp có link>]
//
//   link kênh   youtube.com/@handle · /channel/UC… · /c/… · /user/… (thêm /videos, /shorts, /streams để chọn tab)
//   link video  watch?v= · youtu.be/ · /shorts/<id> · /live/<id>  — gom theo kênh, mỗi kênh chạy một lượt
//   --count     chỉ đếm video của kênh, không lưu
//   --resume    chạy tiếp lượt trước bị đứt (bỏ qua video đã lưu)
//   --dest      thư mục đích; mặc định: Windows → G:\My Drive\YouTube Transcripts · Mac → tony-brain/_ASSETS/Others
//   CLIPPER_REPO=<đường dẫn>  đổi chỗ để repo clipper
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const argv = process.argv.slice(2);
const valueFlags = ['--dest', '--name', '--file'];
const opt = n => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined);
const has = n => argv.includes(n);
let inputs = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && valueFlags.includes(argv[i - 1])));
if (opt('--file')) inputs.push(...(fs.readFileSync(opt('--file'), 'utf8').match(/https?:\/\/\S+/g) || []));
inputs = inputs.flatMap(s => s.match(/https?:\/\/[^\s"'<>]+|(?:www\.)?(?:youtube\.com|youtu\.be)\/[^\s"'<>]+/g) || []);
if (!inputs.length) {
	console.error('Cách dùng: node clip.mjs <link YouTube> [...] [--dest <thư mục>] [--count] [--resume]');
	process.exit(1);
}

const home = os.homedir();
const win = process.platform === 'win32';
const repo = process.env.CLIPPER_REPO || path.join(home, 'Developer', 'GitHub', 'obsidian-clipper');
const runner = path.join(repo, 'scripts', 'channel-clip', 'run-channel.mjs');
if (!fs.existsSync(runner)) { console.error(`Không thấy repo clipper ở ${repo} (đặt CLIPPER_REPO).`); process.exit(1); }
if (!fs.existsSync(path.join(repo, 'dist', 'manifest.json'))) { console.error(`Chưa build extension: cd "${repo}" && npm install && npm run build:chrome`); process.exit(1); }

function defaultDest() {
	if (win && fs.existsSync('G:\\My Drive')) return 'G:\\My Drive\\YouTube Transcripts';
	const vault = path.join(home, 'Developer', 'GitHub', 'tony-brain', '_ASSETS', 'Others');
	if (!win && fs.existsSync(vault)) return vault;
	return path.join(home, 'Downloads', 'YouTube Transcripts');
}
const dest = path.resolve(opt('--dest') || defaultDest());
const tmpRoot = path.join(os.tmpdir(), 'clip-youtube');

const norm = u => (u.startsWith('http') ? u : `https://${u}`).replace(/[),.;]+$/, '');
const videoId = u => (u.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/live\/|\/embed\/)([\w-]{11})(?![\w-])/) || [])[1];
const isChannel = u => /youtube\.com\/(@[\w.-]+|channel\/[\w-]+|c\/[^/?#]+|user\/[^/?#]+)/.test(u) && !videoId(u);

const channels = [], videos = [];
for (const raw of inputs.map(norm)) {
	if (videoId(raw)) videos.push(videoId(raw));
	else if (isChannel(raw)) channels.push(raw);
	else console.warn(`Bỏ qua (không phải link kênh hay video YouTube): ${raw}`);
}

const slug = s => s.replace(/[^\w.-]+/g, '_').slice(0, 60) || 'kenh';
function run(args) {
	return new Promise(resolve => {
		const p = spawn(process.execPath, [runner, ...args], { cwd: repo });
		let out = '';
		const onData = d => { out += d; process.stdout.write(d); };
		p.stdout.on('data', onData); p.stderr.on('data', onData);
		p.on('close', code => resolve({ code, out }));
	});
}
function stamp() {
	const d = new Date(), z = n => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}${z(d.getMinutes())}`;
}
// Dời file .md từ thư mục tạm sang đích; không ghi đè. File danh sách trùng tên thì thêm mốc giờ.
function moveOut(tmpDl) {
	const base = path.join(tmpDl, 'Obsidian Web Clipper');
	const res = [];
	if (!fs.existsSync(base)) return res;
	for (const ch of fs.readdirSync(base)) {
		const from = path.join(base, ch);
		if (!fs.statSync(from).isDirectory()) continue;
		const to = path.join(dest, ch);
		fs.mkdirSync(to, { recursive: true });
		let moved = 0, kept = 0;
		for (const f of fs.readdirSync(from).filter(f => f.endsWith('.md'))) {
			let target = path.join(to, f);
			if (fs.existsSync(target)) {
				if (/Video list\.md$/.test(f)) target = path.join(to, f.replace(/\.md$/, ` (${stamp()}).md`));
				else { kept++; continue; }
			}
			fs.copyFileSync(path.join(from, f), target);
			fs.rmSync(path.join(from, f));
			moved++;
		}
		res.push({ channel: ch, folder: to, moved, kept });
	}
	return res;
}

const summary = [];
async function job(label, channelUrl, extra) {
	const key = slug(label);
	const tmpDl = path.join(tmpRoot, key);
	if (!has('--resume')) fs.rmSync(tmpDl, { recursive: true, force: true });
	fs.mkdirSync(tmpDl, { recursive: true });
	const args = [channelUrl, tmpDl, '--work', path.join(tmpRoot, `profile-${key}`), ...extra];
	if (has('--resume')) args.push('--resume');
	if (has('--count')) args.push('--collect-only');
	console.log(`\n=== ${label} ===`);
	const { code, out } = await run(args);
	const fin = (out.match(/Finished: [^\n|]+/) || out.match(/Found \d+ videos/) || [''])[0].trim();
	const moved = has('--count') ? [] : moveOut(tmpDl);
	summary.push({ label, code, result: fin || '(không đọc được kết quả — xem log ở trên)', moved, error: (out.match(/ERROR: .+/) || [])[0] });
}

// Video lẻ: gom theo kênh (oEmbed của YouTube, miễn phí, không cần khoá).
if (videos.length) {
	const groups = new Map();
	for (const id of [...new Set(videos)]) {
		const o = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`).then(r => r.json()).catch(() => ({}));
		const k = o.author_url || 'unknown';
		if (!groups.has(k)) groups.set(k, { name: opt('--name') || o.author_name || 'YouTube', ids: [] });
		groups.get(k).ids.push(id);
	}
	for (const [url, g] of groups) {
		fs.mkdirSync(tmpRoot, { recursive: true });
		const listFile = path.join(tmpRoot, `list-${slug(g.name)}.txt`);
		fs.writeFileSync(listFile, g.ids.map(id => `https://www.youtube.com/watch?v=${id}`).join('\n'));
		const chUrl = url.startsWith('http') ? url : 'https://www.youtube.com/@youtube';
		await job(`${g.name} (${g.ids.length} video lẻ)`, chUrl, ['--list', listFile, '--name', g.name]);
	}
}
for (const ch of channels) await job(ch, ch, opt('--name') ? ['--name', opt('--name')] : []);

console.log('\n================ KẾT QUẢ ================');
for (const s of summary) {
	console.log(`• ${s.label}: ${s.result}${s.code ? ` (mã thoát ${s.code})` : ''}${s.error ? ` — ${s.error}` : ''}`);
	for (const m of s.moved) console.log(`    → ${m.folder}  (${m.moved} file mới${m.kept ? `, ${m.kept} file đã có nên giữ nguyên` : ''})`);
}
if (summary.some(s => s.code)) process.exitCode = 1;
