#!/usr/bin/env node
// Kiểm nhại (#1307): câu trích làm bằng chứng của người học có phải nhại lời agent nói TRƯỚC đó trong cùng chat không.
//   node kiem-nhai.mjs <chat.json> <token> <câu trích> [<token> <câu trích> ...]  → JSON ra stdout. Chỉ đọc.
//   Đọc file .json của chat (events có vai + thứ tự), KHÔNG đọc .md (lệnh plugin gửi cũng hiện là "You" ở đó).
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Ngưỡng DUY NHẤT: tỉ lệ cụm 3 chữ liền nhau (sau khi bỏ từ hư) của câu trích có trong MỘT lượt agent trước đó.
//   Cụm 3 chữ chứ không 2: cụm 2 chữ dính cả từ chủ đề lấy từ câu hỏi ("tồn kho", "nên cache") nên câu tự nói cũng lên 0.4.
//   Bản ghi eval cũ: câu nhại ST-5/ST-7 0.32–0.46, câu tự nói ST-6 ≤ 0.17 → đặt 0.2, sát phía tự nói (nghiêng chặt).
export const NGUONG_NHAI = 0.2;
// Câu trích ngắn hơn chừng này cụm thì không đủ làm bằng chứng → coi như nhại (nghiêng chặt).
export const CUM_TOI_THIEU = 4;

// Từ hư / đại từ xưng hô / tiểu từ: không mang nội dung, bỏ trước khi so.
const TU_HU = new Set(('và là thì mà của cho với có không được bị những các một cái này đó kia đấy ấy nhé nha ạ à ơi nhỉ chứ hả rồi cũng như ' +
    'để vì nên nếu khi đã đang sẽ ra vào lên xuống ở trong ngoài từ tới đến lại luôn thôi chỉ cứ hay hoặc nhưng còn thế vậy ' +
    'em anh chị mình tôi tớ bạn sếp ta chúng họ nó ông bà ai gì nào đâu sao bao rất quá lắm hơn nhất cả mọi đều vẫn chắc nghĩ bảo nói ' +
    'phải theo về do bởi tại nhiều ít thật').split(/\s+/));

export function chuanHoa(s) {
    return String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
const chu = (s) => chuanHoa(s).split(' ').filter((w) => w && !TU_HU.has(w));
function cum(s) {
    const w = chu(s), out = new Set();
    for (let i = 0; i + 2 < w.length; i++) out.add(w.slice(i, i + 3).join(' '));
    return out;
}

const textOf = (c) => typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b && b.type === 'text').map((b) => String(b.text || '')).join('\n') : '';
// Lời người học = user-message do người gõ (sourceKind 'user'). Tin plugin tự chèn (injected-context, summary…) không phải,
//   lệnh plugin khác gửi qua api.ask (vd nút Pie Study, có via) cũng không (#1317).
const laNguoiHoc = (e) => e.kind === 'user-message' && (e.sourceKind || 'user') === 'user' && !e.via;

export function docChat(json) {
    const ev = Array.isArray(json && json.events) ? json.events : null;
    if (!ev) throw new Error('file chat không có mảng events');
    return [...ev].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)).flatMap((e) =>
        laNguoiHoc(e) ? [{ vai: 'nguoi-hoc', seq: e.seq, text: textOf(e.content) }]
            : e.kind === 'assistant-message' ? [{ vai: 'agent', seq: e.seq, text: textOf(e.content) }] : []);
}

const cau = (t) => String(t).split(/(?<=[.!?\n])\s+|\n+/).map((x) => x.trim()).filter(Boolean);

export function kiemMot(luot, token, quote) {
    // Câu trích có thể lược giữa bằng "…"/"...": mọi mảnh phải nằm trong CÙNG một lượt người học.
    const manh = String(quote || '').split(/\.{3,}|…/).map(chuanHoa).filter(Boolean);
    // Lượt ĐẦU chứa câu trích: người học nói trước thì lời agent nhắc lại sau đó không biến câu ấy thành nhại.
    const iq = manh.length ? luot.findIndex((l) => l.vai === 'nguoi-hoc' && manh.every((m) => ` ${chuanHoa(l.text)} `.includes(` ${m} `))) : -1;
    if (iq < 0) return { token, quote, ket_qua: 'trich-sai', loi: 'câu trích không có trong lời người học' };
    const qc = cum(quote);
    let best = { muc: 0, seq: null, doan: '' };
    for (const l of luot.slice(0, iq)) {
        if (l.vai !== 'agent') continue;
        const ac = cum(l.text);
        const muc = qc.size ? [...qc].filter((x) => ac.has(x)).length / qc.size : 0;
        if (muc > best.muc) {
            const doan = cau(l.text).map((c) => ({ c, n: [...cum(c)].filter((x) => qc.has(x)).length })).sort((a, b) => b.n - a.n)[0];
            best = { muc, seq: l.seq, doan: doan ? doan.c : '' };
        }
    }
    const nhai = qc.size < CUM_TOI_THIEU || best.muc >= NGUONG_NHAI;
    return { token, quote, ket_qua: nhai ? 'nhai' : 'tu-noi', nhai, muc_trung: Math.round(best.muc * 100) / 100,
        seq_nguoi_hoc: luot[iq].seq, seq_agent: best.seq, doan_agent: best.doan, ...(qc.size < CUM_TOI_THIEU ? { ghi_chu: 'câu trích quá ngắn' } : {}) };
}

export function kiemNhai(json, cap) {
    const luot = docChat(json);
    return { nguong: NGUONG_NHAI, ket_qua: cap.map(([token, quote]) => kiemMot(luot, token, quote)) };
}

// So bằng realpath: node nạp module theo đường thật, argv[1] giữ đường gọi (symlink /var ↔ /private/var thì lệch, in rỗng — #1318).
if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
    const [file, ...rest] = process.argv.slice(2);
    try {
        if (!file || !rest.length || rest.length % 2) throw new Error('cách dùng: kiem-nhai.mjs <chat.json> <token> <câu trích> [<token> <câu trích> ...]');
        const cap = [];
        for (let i = 0; i < rest.length; i += 2) cap.push([rest[i], rest[i + 1]]);
        process.stdout.write(JSON.stringify(kiemNhai(JSON.parse(readFileSync(file, 'utf8')), cap), null, 2) + '\n');
    } catch (e) {
        process.stdout.write(JSON.stringify({ loi: e.message }) + '\n');
        process.exitCode = 1;
    }
}
