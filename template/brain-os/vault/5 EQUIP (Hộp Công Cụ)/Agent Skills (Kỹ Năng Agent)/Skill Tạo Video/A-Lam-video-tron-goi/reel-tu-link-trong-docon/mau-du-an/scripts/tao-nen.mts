// Tạo ảnh nền 9:16 (không chữ) bằng ChatGPT Images (GPT Image 2 qua Codex, gói ChatGPT, 0đ thêm).
//   cd ~/Github/freedom_os && npx tsx <dự án>/scripts/tao-nen.mts <dự án>/nen-vu-tru [tên mẫu…]
// Đọc lenh.json → raw/<tên>.png, cộng dồn lượt vào luot.json. Chỉ đọc DB.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = process.env.FREEDOM_OS ?? path.join(os.homedir(), 'Github/freedom_os');
const { ensureDatabaseReadOnly } = await import(path.join(root, 'src/db.js'));
const { chatgptAdapter } = await import(path.join(root, 'src/kol/providers/chatgpt.js'));
ensureDatabaseReadOnly();

const args = process.argv.slice(2);
const dir = path.resolve(args.shift() ?? '');
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'lenh.json'), 'utf-8'));
const todo = cfg.mau.filter((m: { ten: string }) => !args.length || args.includes(m.ten));
const model = chatgptAdapter.models()[0];
fs.mkdirSync(path.join(dir, 'raw'), { recursive: true });
const ok = (await Promise.all(todo.map(async (m: { ten: string; prompt: string }) => {
  const t = Date.now();
  try {
    const res = await chatgptAdapter.generateImage({ model, prompt: `${m.prompt}\n\n${cfg.chung}`, aspect: '9:16', quality: 'high', count: 1, refs: [], idempotencyKey: `nen-${m.ten}-${t}` });
    fs.writeFileSync(path.join(dir, 'raw', `${m.ten}.png`), res.outputs[0].bytes);
    console.log(`OK ${m.ten} ${Math.round((Date.now() - t) / 1000)}s`);
    return true;
  } catch (e) {
    console.log(`FAIL ${m.ten} ${Math.round((Date.now() - t) / 1000)}s ${(e as Error).message}`);
    return false;
  }
}))).filter(Boolean).length;
const logFile = path.join(dir, 'luot.json');
const log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf-8')) : { luot: 0, lan: [] };
log.luot += todo.length;
log.lan.push({ at: new Date().toISOString(), mau: todo.map((m: { ten: string }) => m.ten), ok });
fs.writeFileSync(logFile, JSON.stringify(log, null, 2));
console.log(`Xong ${ok}/${todo.length}. Tổng lượt GPT Image: ${log.luot}`);
