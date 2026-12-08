// [BW] Sự thật thương hiệu Bluewind dùng chung cho web (Brand Guard, Trung tâm) và server (công cụ MCP cho bot).
// Nguồn: brand playbook của khách + bluewind.vn. Không thêm điều chưa xác nhận: thiếu thì để agent hỏi người.

export const BW_BRAND = {
  name: 'BLUEWIND',
  company: 'Công ty TNHH sản xuất thương mại và dịch vụ Bluewind',
  hotline: '0868.456.394',
  hours: '8:30–21:30',
  tagline: 'Everyday Footwear',
  territory: 'Tôn dáng',
  hook: 'Mang vào là thấy dáng khác.',
  promise: ['Cao hơn', 'Gọn chân hơn', 'Êm cả ngày'],
  service: 'Fit Guarantee: tư vấn size theo từng model, hỗ trợ đổi size lần đầu trong 7 ngày, lưu size khách đã mua cho lần sau.',
  audience: 'Nữ 25–35 tuổi (German Trainer: 22–35), thời trang ứng dụng, dễ phối.',
  hero: { name: 'Giày German Trainer nữ retro', price: 699000, sizes: [35, 36, 37, 38, 39, 40], colors: ['Be', 'Hồng'], sole: 'Đế khoảng 4 cm, tôn dáng khoảng 3 cm' },
} as const;

export interface BwRule {
  id: string;
  rule: string;
  why: string;
  /** Cụm từ bị chặn (so khớp không phân biệt hoa thường). */
  block: string[];
  /** Gợi ý viết lại. */
  fix: string;
}

export const BW_HARD_RULES: BwRule[] = [
  { id: 'R1', rule: 'Không gọi sản phẩm là “giày độn đế”.', why: 'Độ cao đế chỉ là công cụ tạo hiệu ứng tôn dáng, không phải định vị.', block: ['giày độn đế', 'độn đế', 'giày độn'], fix: 'Viết “giày tôn dáng”, “đế khoảng 4 cm, tôn dáng khoảng 3 cm”.' },
  { id: 'R2', rule: 'Không overclaim: “fit mọi bàn chân”, “không đau chân”, “êm nhất”, “công nghệ độc quyền”.', why: 'Chỉ nói điều chứng minh được.', block: ['fit mọi bàn chân', 'vừa mọi bàn chân', 'không đau chân', 'không bao giờ đau', 'êm nhất', 'công nghệ độc quyền', 'số 1 việt nam'], fix: 'Nói điều có bằng chứng: “wear-test 8 tiếng”, “tư vấn size theo model, đổi size lần đầu 7 ngày”.' },
  { id: 'R3', rule: 'Không body-shaming: không tạo mặc cảm chiều cao, cân nặng, hình thể.', why: 'Thông điệp là tôn dáng để mặc đẹp và tự tin hơn.', block: ['lùn', 'chân ngắn', 'béo', 'chân xấu', 'chân to', 'mập'], fix: 'Đổi sang lợi ích tích cực: “trông cao hơn”, “chân gọn hơn”, “tỷ lệ cân đối hơn”.' },
  { id: 'R4', rule: 'Before/After cùng outfit, cùng góc máy, cùng tư thế — chỉ đổi giày. Không kéo chân.', why: 'Bằng chứng phải trung thực.', block: ['kéo chân', 'chỉnh chân dài'], fix: 'Quay lại cùng outfit, cùng góc, cùng tư thế; chỉ thay giày.' },
  { id: 'R5', rule: 'Không bịa giá, khuyến mãi, thành phần, chứng nhận.', why: 'Sự thật sản phẩm chỉ lấy từ nhãn và tài liệu sản phẩm.', block: ['giảm 50%', 'freeship toàn quốc', 'chứng nhận', 'mua 1 tặng 1', 'da thật 100%'], fix: 'Chỉ dùng giá 699.000đ và khuyến mãi đã được duyệt trong Bộ não.' },
  { id: 'R6', rule: 'Không hứa bảo hành bong đế.', why: 'Chính sách bảo hành bong đế chưa được xác nhận.', block: ['bảo hành bong đế', 'bảo hành trọn đời', 'không bao giờ bong'], fix: 'Chuyển câu hỏi bảo hành cho nhân viên; không hứa thay.' },
  { id: 'R7', rule: 'Không dùng “êm — nhẹ — đẹp” làm thông điệp chính đứng độc lập.', why: 'Đó là bằng chứng hỗ trợ cho promise “cao hơn — gọn chân hơn — êm cả ngày”.', block: ['êm nhẹ đẹp', 'êm - nhẹ - đẹp', 'êm, nhẹ, đẹp'], fix: 'Mở bằng tôn dáng: “Cao hơn — gọn chân hơn — êm cả ngày”.' },
];

export interface BwGuardHit { ruleId: string; phrase: string; index: number }

/** Quét câu chữ theo luật cứng. Cụm ngắn nằm trong cụm dài đã khớp thì bỏ (không đếm “độn đế” hai lần). */
export function bwGuardCheck(text: string): { ok: boolean; hits: BwGuardHit[]; mentionsSole: boolean; approxOk: boolean } {
  const lower = text.toLowerCase();
  const raw: BwGuardHit[] = [];
  for (const r of BW_HARD_RULES) {
    for (const p of r.block) {
      let from = 0;
      for (;;) {
        const i = lower.indexOf(p, from);
        if (i < 0) break;
        // "lùn", "béo"… chỉ khớp nguyên từ.
        const before = i > 0 ? lower[i - 1]! : ' ';
        const after = lower[i + p.length] ?? ' ';
        if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) raw.push({ ruleId: r.id, phrase: p, index: i });
        from = i + p.length;
      }
    }
  }
  const hits = raw.filter((h) => !raw.some((o) => o !== h && o.phrase.length > h.phrase.length && o.index <= h.index && h.index + h.phrase.length <= o.index + o.phrase.length));
  hits.sort((a, b) => a.index - b.index);
  // Nói số đo đế thì phải có "khoảng".
  const mentionsSole = /\b(4|3)\s?cm\b/.test(lower);
  const approxOk = !mentionsSole || /khoảng\s+(4|3)\s?cm/.test(lower);
  return { ok: hits.length === 0 && approxOk, hits, mentionsSole, approxOk };
}
