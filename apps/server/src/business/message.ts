// Lời giao việc cho bot business-model (tiếng Việt, gửi qua Bot API).
import { BMC_BLOCK_LABELS, RECORD_PATHS, type BmcBlock, type BmcData, type BmcHandoffMode, type BmcQuestion } from '@aios/shared';

export function buildBmcMessage(a: { mode: BmcHandoffMode; block?: BmcBlock; note: string; record: BmcData | null; questions: readonly BmcQuestion[] }): string {
  const ans = a.record?.phongVan ?? {};
  const has = (id: string) => !!ans[id]?.trim();
  const answered = a.questions.filter((q) => has(q.id));
  const out: string[] = [];
  const hdr = 'Việc anh Hoàng giao từ AIOS › Mô hình kinh doanh (Business Model Canvas).';
  if (a.mode === 'fill') {
    out.push(`${hdr} Chế độ: ĐIỀN CANVAS từ câu trả lời phỏng vấn và Kho kiến thức, đủ 9 khối.`, '');
    out.push('CÂU TRẢ LỜI PHỎNG VẤN');
    for (const q of a.questions) out.push(has(q.id) ? `- [${q.id}] ${q.vi}\n  → ${ans[q.id]!.trim()}` : `- [${q.id}] ${q.vi}\n  → (chưa trả lời)`);
    out.push('', 'Cách làm: gọi bmc_doc, tìm thêm bằng kien_thuc_tim, rồi ghi bằng bmc_ghi (che_do "thay") cho cả 9 khối. Ý chưa chắc đánh xacNhan "gia-dinh" kèm nguon. Xong đặt trang_thai "cho-duyet", báo mỗi khối đổi gì và 3 giả định yếu nhất cần kiểm chứng.');
  } else if (a.mode === 'interview') {
    out.push(`${hdr} Chế độ: PHỎNG VẤN anh Hoàng ngay trong chat, rồi điền canvas.`, '');
    out.push(`Đã trả lời (${answered.length}/${a.questions.length}): ${answered.length ? answered.map((q) => q.id).join(', ') : '(chưa có câu nào)'}.`);
    const todo = a.questions.filter((q) => !has(q.id));
    out.push(todo.length ? `Còn phải hỏi, theo thứ tự: ${todo.map((q) => `[${q.id}] ${q.vi}`).join(' | ')}` : 'Đã đủ câu trả lời: không hỏi thêm, chuyển sang điền canvas.');
    out.push('', 'Cách làm: gọi bmc_doc trước. Hỏi MỘT câu mỗi lượt, ngắn, thân thiện, bỏ qua câu đã trả lời. Mỗi câu trả lời lưu NGAY bằng bmc_ghi phong_van. Hỏi xong thì điền 9 khối (xacNhan "gia-dinh" cho ý chưa được anh xác nhận), đặt trang_thai "cho-duyet", báo mỗi khối đổi gì và 3 giả định yếu nhất.');
  } else {
    const b = a.block as BmcBlock;
    const l = BMC_BLOCK_LABELS[b];
    out.push(`${hdr} Chế độ: LÀM LẠI / BỔ SUNG MỘT KHỐI: ${l.vi} (${l.en}, mã ${b}). Không đụng các khối khác.`, '');
    out.push(`Gợi ý khối: ${l.hint}`);
    const cur = a.record?.[b] ?? [];
    out.push(cur.length ? `Hiện có ${cur.length} ý: ${cur.map((i) => i.text).join(' | ')}` : 'Khối này đang trống.');
    const rel = a.questions.filter((q) => q.block === b && has(q.id));
    if (rel.length) out.push('Câu trả lời liên quan: ' + rel.map((q) => `[${q.id}] ${ans[q.id]!.trim()}`).join(' | '));
    out.push('', `Cách làm: gọi bmc_doc, tìm thêm bằng kien_thuc_tim, ghi bằng bmc_ghi với khoi {${b}: [...]} (che_do "thay" nếu làm lại, "them" nếu bổ sung). Báo đã đổi gì và giả định yếu nhất của khối.`);
  }
  if (a.note.trim()) out.push('', `Lời nhắn của anh Hoàng: ${a.note.trim()}`);
  out.push('', `Hồ sơ: ${RECORD_PATHS.bmc} (thư mục chinh). Chỉ ghi bằng bmc_ghi. Không bịa số liệu.`);
  return out.join('\n');
}
