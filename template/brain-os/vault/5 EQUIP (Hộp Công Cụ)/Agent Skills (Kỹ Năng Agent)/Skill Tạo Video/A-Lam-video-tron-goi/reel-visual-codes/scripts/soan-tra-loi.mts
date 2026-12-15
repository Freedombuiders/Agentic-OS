// Soạn mẫu tự trả lời comment từ khoá từ <dự án>/lenh.json → <dự án>/tra-loi/{mau.json,luat.json}, kiểm giới hạn 1.000 ký tự tin nhắn riêng.
//   npx tsx ~/.claude/skills/reel-visual-codes/scripts/soan-tra-loi.mts <dự án> <pageId> <postId dạng pageId_postId>
// Chỉ ghi file; cài lên hệ thống bằng dat-tra-loi.sh sau khi chủ duyệt đăng.
import fs from 'node:fs';
import path from 'node:path';

const [dirArg, pageId, postIdArg] = process.argv.slice(2);
const dir = path.resolve(dirArg ?? '');
if (!pageId || !postIdArg) throw new Error('cần <dự án> <pageId> <postId>');
const postId = postIdArg.includes('_') ? postIdArg : `${pageId}_${postIdArg}`; // poller so khớp dạng pageId_postId
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'lenh.json'), 'utf-8'));
const r = cfg.reply;
const privateText = [
  r.dmIntro,
  `KEEP: ${cfg.dmKeep}`,
  ...cfg.codes.map((c: { name: string; dm: string }, i: number) => `${i + 1}. ${c.name}\n${c.dm}`),
  ...(r.dmOutro ? [r.dmOutro] : []),
].join('\n\n');
const mau = { pageId, postId, name: r.name, keywords: r.keywords, matchMode: 'contains', variants: r.publicVariants, privateText, enabled: true };
const luat = { pageId, postId, config: { instructions: r.otherCommentsInstructions } };
fs.mkdirSync(path.join(dir, 'tra-loi'), { recursive: true });
fs.writeFileSync(path.join(dir, 'tra-loi/mau.json'), JSON.stringify(mau, null, 2));
fs.writeFileSync(path.join(dir, 'tra-loi/luat.json'), JSON.stringify(luat, null, 2));
const n = [...privateText].length;
console.log(`tin nhắn riêng: ${n}/1000 ký tự ${n > 1000 ? '→ QUÁ GIỚI HẠN, rút gọn dmIntro/dm' : 'OK'}`);
if (n > 1000) process.exit(1);
