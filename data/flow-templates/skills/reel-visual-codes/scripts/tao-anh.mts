// Chạy từng lệnh trong <dự án>/lenh.json qua ChatGPT Images (Codex, gói ChatGPT, 0đ thêm) trên cùng 1 ảnh gốc.
//   cd ~/Github/freedom_os && npx tsx ~/.claude/skills/reel-visual-codes/scripts/tao-anh.mts <dự án> [--dm] [tên lệnh…]
// Mặc định dùng câu đầy đủ (prompt + keep) → <dự án>/anh/<tên>.png, kèm 00-anh-goc.png và cau-hinh.json cho dung.sh.
// --dm: chạy bản ngắn ngôi thứ nhất gửi trong tin nhắn (dm + dmKeep) → <dự án>/anh-dm/, để chắc người xem chép về vẫn ra ảnh đúng.
// Chỉ đọc cài đặt, không ghi DB.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = process.env.FREEDOM_OS ?? path.join(os.homedir(), 'Github/freedom_os');
const { ensureDatabaseReadOnly } = await import(path.join(root, 'src/db.js'));
const { chatgptAdapter } = await import(path.join(root, 'src/kol/providers/chatgpt.js'));
ensureDatabaseReadOnly();

const args = process.argv.slice(2);
const dir = path.resolve(args.shift() ?? '');
const dm = args.includes('--dm');
const only = args.filter((a) => a !== '--dm');
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'lenh.json'), 'utf-8'));
const base = path.resolve(dir, cfg.base);
const outDir = path.join(dir, dm ? 'anh-dm' : 'anh');
fs.mkdirSync(outDir, { recursive: true });
const name = (c: { code: string }) => c.code.replace(/^\//, '');
if (!dm) {
  fs.copyFileSync(base, path.join(outDir, '00-anh-goc.png'));
  fs.writeFileSync(path.join(outDir, 'cau-hinh.json'), JSON.stringify({ codes: cfg.codes.map((c: { code: string }) => ({ code: c.code, file: `${name(c)}.png` })) }, null, 2));
}
const model = chatgptAdapter.models()[0];
const todo = cfg.codes.filter((c: { code: string }) => !only.length || only.includes(name(c)));

await Promise.all(todo.map(async (c: { code: string; prompt: string; dm: string }) => {
  const t = Date.now();
  const prompt = dm ? `${c.dm} ${cfg.dmKeep}` : `${c.prompt} ${cfg.keep}`;
  try {
    const res = await chatgptAdapter.generateImage({
      model, prompt, aspect: '9:16', quality: 'high', count: 1,
      refs: [{ path: base, mime: 'image/png', role: 'identity' as never, label: 'the photo to re-shoot' }],
      idempotencyKey: `visual-code-${name(c)}-${t}`,
    });
    const out = res.outputs[0];
    const file = path.join(outDir, `${name(c)}.png`);
    fs.writeFileSync(file, out.bytes);
    console.log(`OK ${name(c)} ${Math.round((Date.now() - t) / 1000)}s ${file}${out.mime === 'image/png' ? '' : ` (${out.mime})`}`);
  } catch (e) {
    console.log(`FAIL ${name(c)} ${Math.round((Date.now() - t) / 1000)}s ${(e as Error).message}`);
  }
}));
