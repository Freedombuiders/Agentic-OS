// Bộ kiểm luật: từng luật bắt đúng, không bắt nhầm; đọc số chữ; giá; bảo hành; dẫn truyện; kịch bản K11 phải sạch.
import fs from 'node:fs';
import path from 'node:path';
import type { BwProduct, BwScene } from '@aios/shared';
import { describe, expect, it } from 'vitest';
import { lintScenes, lintText, vietnameseWordsToVnd } from './lint.js';

function product(over: Partial<BwProduct> = {}): BwProduct {
  return {
    id: 'bwp_aaaaaaaaaaaa', slug: 'german-trainer', name: 'German Trainer', status: 'verified', priceVnd: 699000, sizeRange: '35-40',
    summaryVi: '', lockTemplateEn: '', soleNoteVi: '', materialsVi: '', colors: [], allowedClaimsVi: [], bannedClaimsVi: [], limitsVi: [],
    policy: { sizeExchangeVi: 'Hỗ trợ đổi size lần đầu trong 7 ngày', warrantyVi: '', shippingVi: '' },
    sources: [], conflicts: [], notes: '', createdAt: '', updatedAt: '', photoPaths: {}, ...over,
  };
}
const rules = (r: { issues: { rule: string }[] }): string[] => r.issues.map((i) => i.rule);

describe('đọc số chữ tiếng Việt', () => {
  it.each([
    ['sáu trăm chín mươi chín nghìn', 699000],
    ['bốn trăm hai mươi chín nghìn', 429000],
    ['sáu trăm chín mươi chín ngàn', 699000],
    ['một triệu hai trăm nghìn', 1_200_000],
    ['hai triệu rưỡi', 2_500_000],
    ['hai trăm linh năm nghìn', 205000],
    ['mười lăm nghìn', 15000],
    ['hai mươi mốt nghìn', 21000],
    ['bốn mươi tư nghìn', 44000],
    ['bảy trăm nghìn', 700000],
    ['năm nghìn', 5000],
    ['chín triệu chín trăm chín mươi chín nghìn chín trăm chín mươi chín', 9_999_999],
    ['ba lăm', null],
  ])('%s', (phrase, want) => {
    expect(vietnameseWordsToVnd(phrase)).toBe(want);
  });
});

describe('luật thương hiệu có mẫu bắt', () => {
  it('bắt từng luật và trả đoạn nguyên văn có dấu', () => {
    const cases: [string, string, string][] = [
      ['Đây là giày độn đế nhìn cao hơn', 'khong-do-de', 'giày độn'],
      ['Giày này vừa mọi bàn chân luôn', 'khong-fit-moi-chan', 'mọi bàn chân'],
      ['Đi cả ngày không đau chân nhé', 'khong-het-dau-chan', 'không đau chân'],
      ['Đôi này êm nhất trong tầm giá', 'khong-em-nhat', 'êm nhất'],
      ['Có công nghệ độc quyền FitLift', 'khong-cong-nghe-doc-quyen', 'công nghệ độc quyền'],
      ['Người lùn tịt cũng mang được', 'khong-mac-cam', 'người lùn'],
      ['Bảo hành bong đế trọn đời', 'khong-bao-hanh-doi', 'Bảo hành bong'],
      ['Hôm nay freeship toàn quốc', 'khong-bia-khuyen-mai', 'freeship'],
    ];
    for (const [text, rule, match] of cases) {
      const r = lintText(text);
      const hit = r.issues.find((i) => i.rule === rule);
      expect(hit, `${rule}: ${text}`).toBeDefined();
      expect(hit?.match.toLowerCase()).toContain(match.toLowerCase());
      expect(text).toContain(hit?.match as string);
      expect(r.ok).toBe(false);
    }
  });

  it('không bắt nhầm câu bình thường', () => {
    const ok = [
      'Đế khoảng bốn phân, tôn dáng khoảng ba phân. Nhìn cao hơn, gọn chân hơn.',
      'Bạn chân tôi to hơn một chút thì chọn lên một size nhé.', // "chân tôi" không phải "chân to"
      'Mình đi hơn 10 nghìn bước vẫn ổn.', // "so 1"/"số 1" không khớp trong "10"
      'Chưa chắc size, cứ nhắn shop tư vấn, hỗ trợ đổi size lần đầu.',
    ];
    for (const t of ok) expect(lintText(t).issues, t).toEqual([]);
  });

  it('so khớp không phân biệt hoa thường và có dấu/không dấu', () => {
    expect(lintText('GIAY DON DE').ok).toBe(false);
    expect(lintText('Tốt Nhất').ok).toBe(false);
  });

  it('luật cấm áp dụng cả cho action, nhưng giá/dẫn truyện thì không', () => {
    expect(lintText('khoe giày độn đế', { kind: 'action' }).ok).toBe(false);
    const r = lintText('Chị gái nói: 429.000đ', { kind: 'action', product: product() });
    expect(r.issues).toEqual([]);
  });
});

describe('giá', () => {
  const p = product();
  it('giá đúng không bị bắt (cả dạng số và chữ)', () => {
    for (const t of ['Giá 699.000đ một đôi', 'Giá 699.000 đ nhé', 'Chỉ 699k', 'Giá 699 nghìn', 'Giá 699,000', 'sáu trăm chín mươi chín nghìn, size ba lăm đến bốn mươi']) {
      expect(lintText(t, { product: p }).issues, t).toEqual([]);
    }
  });
  it('giá sai bị bắt ở mọi dạng', () => {
    for (const [t, m] of [
      ['Giá 429.000đ thôi', '429.000đ'], ['Chỉ 429k', '429k'], ['Giá 429 nghìn', '429 nghìn'], ['Giá 429,000', '429,000'],
      ['Giá bốn trăm hai mươi chín nghìn', 'bốn trăm hai mươi chín nghìn'], ['Giá 1,2 triệu', '1,2 triệu'],
    ] as const) {
      const r = lintText(t, { product: p });
      const hit = r.issues.find((i) => i.rule === 'gia-sai');
      expect(hit, t).toBeDefined();
      expect(hit?.severity).toBe('error');
      expect(hit?.match).toBe(m);
      expect(r.ok).toBe(false);
    }
  });
  it('bỏ qua kiểm giá khi không có sản phẩm hoặc sản phẩm chưa có giá', () => {
    expect(lintText('Giá 429.000đ').issues).toEqual([]);
    expect(lintText('Giá 429.000đ', { product: product({ priceVnd: null }) }).issues).toEqual([]);
  });
  it('số không phải tiền thì không bắt', () => {
    for (const t of ['Size 35 đến 40', 'Đi 10.000 bước ở Đà Lạt', 'Cao 1m55, đế 4 phân', 'Đi làm từ 8 giờ đến 6 giờ chiều']) {
      expect(lintText(t, { product: p }).issues, t).toEqual([]);
    }
  });
});

describe('bảo hành, đổi size, dẫn truyện, cụm cấm riêng', () => {
  it('bảo hành khi chính sách rỗng', () => {
    const r = lintText('Giày có bảo hành 6 tháng nhé', { product: product() });
    expect(rules(r)).toContain('bao-hanh-chua-xac-nhan');
    expect(r.ok).toBe(false);
  });
  it('bảo hành khi đã xác nhận thì không bắt (kể cả luật bảo hành bong đế)', () => {
    const p = product({ policy: { sizeExchangeVi: '', warrantyVi: 'Bảo hành bong đế 3 tháng', shippingVi: '' } });
    expect(lintText('Bảo hành bong đế 3 tháng', { product: p }).issues).toEqual([]);
  });
  it('không có sản phẩm thì không kiểm chính sách bảo hành riêng', () => {
    expect(rules(lintText('Có bảo hành 6 tháng'))).not.toContain('bao-hanh-chua-xac-nhan');
  });
  it('đổi size sai số ngày chỉ cảnh báo', () => {
    const bad = lintText('Được đổi size trong 30 ngày nhé', { product: product() });
    const hit = bad.issues.find((i) => i.rule === 'doi-size-so-ngay');
    expect(hit?.severity).toBe('warn');
    expect(bad.ok).toBe(true);
    expect(rules(lintText('Được đổi size trong 7 ngày nhé', { product: product() }))).not.toContain('doi-size-so-ngay');
    expect(rules(lintText('30 ngày đổi size miễn phí', { product: product() }))).toContain('doi-size-so-ngay');
  });
  it('dẫn truyện', () => {
    for (const t of ['Chị gái nói nhỏ với máy: ngày mai em đi làm.', 'Bạn cùng phòng nói: đôi này đẹp quá.', 'Mẹ nói: con mang đi.', 'Nói nhỏ với máy, đôi này ổn.']) {
      const r = lintText(t);
      expect(rules(r), t).toContain('dan-truyen');
      expect(r.ok).toBe(false);
    }
    expect(lintText('Ngày mai em mình đi làm buổi đầu tiên. Mình giấu món này từ hôm qua.').issues).toEqual([]);
    expect(lintText('Mình nói thật, đôi này đi êm.').issues).toEqual([]);
  });
  it('cụm cấm riêng của sản phẩm', () => {
    const p = product({ bannedClaimsVi: ['chống nước', 'da thật 100%'] });
    const r = lintText('Đôi này chống nước tốt', { product: p });
    expect(rules(r)).toContain('ban-ra-bannedClaims');
    expect(r.issues.find((i) => i.rule === 'ban-ra-bannedClaims')?.match).toBe('chống nước');
    expect(lintText('Da lộn kỵ nước nên tránh mưa', { product: p }).issues).toEqual([]);
  });
  it('sản phẩm draft hay còn conflict không phải lỗi của câu chữ', () => {
    const p = product({ status: 'draft', conflicts: [{ field: 'price', ours: '', theirs: '', note: '', resolved: false }] });
    expect(lintText('Đôi này đi êm cả ngày', { product: p }).issues).toEqual([]);
  });
});

describe('lintScenes', () => {
  const line = 'Sáng đi làm, tối còn hẹn bạn. Hôm nay mình thử chỉ mang đúng một đôi German Trainer màu Be.';
  const mk = (n: number, over: Partial<BwScene> = {}): BwScene => ({ n, durationSec: 10, line, action: '', note: '', ...over });
  const five = (): BwScene[] => [1, 2, 3, 4, 5].map((n) => mk(n));

  it('5 cảnh chuẩn không có error', () => {
    const scenes = five();
    scenes[4] = mk(5, { line: 'German Trainer Bluewind, giá 699 nghìn, size 35 đến 40. Chưa chắc size, cứ nhắn shop tư vấn nhé các bạn ơi.' });
    const r = lintScenes(scenes, { product: product() });
    expect(r.ok).toBe(true);
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(rules(r)).not.toContain('so-canh');
    expect(rules(r)).not.toContain('thoi-luong');
  });

  it('số cảnh: 4 là warn, 2 và 7 là error', () => {
    expect(lintScenes(five().slice(0, 4)).issues.find((i) => i.rule === 'so-canh')?.severity).toBe('warn');
    expect(lintScenes(five().slice(0, 2)).issues.find((i) => i.rule === 'so-canh')?.severity).toBe('error');
    const seven = [1, 2, 3, 4, 5, 6, 7].map((n) => mk(n));
    expect(lintScenes(seven).ok).toBe(false);
  });

  it('ghi rõ Cảnh N trong message', () => {
    const scenes = five();
    scenes[2] = mk(3, { line: `${line} Đôi này êm nhất.` });
    const r = lintScenes(scenes);
    const hit = r.issues.find((i) => i.rule === 'khong-em-nhat');
    expect(hit?.message.startsWith('Cảnh 3:')).toBe(true);
    expect(r.ok).toBe(false);
  });

  it('thoại: thiếu, quá dài (error), ngắn (warn)', () => {
    const scenes = five();
    scenes[0] = mk(1, { line: '' });
    scenes[1] = mk(2, { line: Array.from({ length: 50 }, () => 'từ').join(' ') });
    scenes[2] = mk(3, { line: 'Quá ngắn nhé' });
    const r = lintScenes(scenes);
    expect(r.issues.find((i) => i.rule === 'thieu-thoai')?.severity).toBe('warn');
    expect(r.issues.find((i) => i.rule === 'thoai-qua-dai')?.severity).toBe('error');
    expect(r.issues.find((i) => i.rule === 'thoai-do-dai')?.severity).toBe('warn');
    expect(r.ok).toBe(false);
  });

  it('thời lượng ngoài 40–60 s cảnh báo; cảnh cuối ngắn hơn được tính', () => {
    expect(rules(lintScenes(five()))).not.toContain('thoi-luong'); // 5 x 9,5 = 47,5
    const short = five().map((s) => ({ ...s, durationSec: 6 }));
    expect(rules(lintScenes(short))).toContain('thoi-luong'); // 30 s
    const tail = five();
    tail[4] = mk(5, { durationSec: 4 });
    expect(rules(lintScenes(tail))).not.toContain('thoi-luong'); // 4 x 9,5 + 4 = 42
  });

  it('cảnh cuối không nhắc giá/size/CTA thì cảnh báo thieu-cta', () => {
    const scenes = five();
    scenes[4] = mk(5, { line: 'Đôi giày này đi rất dễ chịu, mình thích lắm, đi làm hay đi chơi đều hợp với mọi bộ đồ.' });
    expect(rules(lintScenes(scenes))).toContain('thieu-cta');
    scenes[4] = mk(5, { line: 'Giày German Trainer size 35 đến 40, cứ nhắn shop nhé, mình sẽ tư vấn cho bạn chọn đúng nhé.' });
    expect(rules(lintScenes(scenes))).not.toContain('thieu-cta');
  });

  it('action chỉ kiểm luật cấm, không kiểm giá', () => {
    const scenes = five();
    scenes[0] = mk(1, { action: 'Price tag 429.000đ, giày độn đế' });
    const r = lintScenes(scenes, { product: product() });
    expect(rules(r)).toContain('khong-do-de');
    expect(rules(r)).not.toContain('gia-sai');
    expect(r.issues.find((i) => i.rule === 'khong-do-de')?.message).toContain('Cảnh 1 (hành động)');
  });
});

describe('kịch bản K11 (seed)', () => {
  const vo = path.resolve(__dirname, '../../../../data/bluewind/seed/k11/vo.txt');
  const exists = fs.existsSync(vo);
  it.skipIf(!exists)('sạch với sản phẩm giá 699000', () => {
    const lines = fs.readFileSync(vo, 'utf8').split(/\r?\n/).map((l) => l.replace(/<#[\d.]+#>/g, '').trim()).filter(Boolean);
    expect(lines.length).toBe(5);
    const scenes: BwScene[] = lines.map((l, i) => ({ n: i + 1, durationSec: 10, line: l, action: '', note: '' }));
    const r = lintScenes(scenes, { product: product() });
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(r.ok).toBe(true);
    // Giá chữ "sáu trăm chín mươi chín nghìn" trong cảnh 5 phải được đọc đúng, không bị bắt là giá sai.
    expect(rules(r)).not.toContain('gia-sai');
    // Cùng câu đó mà giá sản phẩm khác thì phải bị bắt.
    expect(rules(lintScenes(scenes, { product: product({ priceVnd: 429000 }) }))).toContain('gia-sai');
  });
});
