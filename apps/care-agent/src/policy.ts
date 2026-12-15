// Nhóm hàng bot không tự chăm (mặc định: sức khoẻ/TPCN/thuốc). Gặp là IM LẶNG: không nhắn khách, không lưu nháp,
// chuyển hội thoại cho sale (needs_human) để sale xử lý tay. Chặn bằng mã ở ba chốt, không dựa vào mô hình tự giác:
//   1. Trước mô hình: tin khách chưa trả lời có từ khoá nhóm cấm (hoặc tên sản phẩm cấm) → chuyển ngay, không gọi mô hình.
//   2. Trong lúc tra: tim_san_pham ra sản phẩm cấm ở đầu kết quả → dừng vòng lặp ngay, không trả dữ liệu đó cho mô hình.
//   3. Sau mô hình: câu sắp gửi nhắc tên/từ khoá nhóm cấm → bỏ câu, chuyển sale.
import fs from 'node:fs';
import { fold, type Product } from './knowledge.js';

export interface RestrictedGroup { id: string; label: string; categories: string[]; productKeywords: string[]; messageKeywords: string[] }
export interface PolicyHit { group: string; label: string; via: 'tin-khach' | 'san-pham' | 'cau-tra-loi'; match: string }

const lower = (s: string) => s.normalize('NFC').toLowerCase();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Ranh giới từ theo chữ cái Unicode: "ho" không khớp "hồ", "kẽm" không khớp "kem".
const wordRe = (w: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(w)}(?![\\p{L}\\p{N}])`, 'u');

class Matcher {
  private readonly exact: { kw: string; re: RegExp }[];
  private readonly folded: { kw: string; re: RegExp }[];
  constructor(keywords: string[]) {
    const ks = [...new Set(keywords.map((k) => lower(k.trim())).filter(Boolean))];
    this.exact = ks.map((kw) => ({ kw, re: wordRe(kw) }));
    // Bản bỏ dấu (khách gõ không dấu): chỉ từ khoá dài hoặc nhiều chữ, tránh trùng nghĩa.
    this.folded = ks.filter((kw) => kw.includes(' ') || fold(kw).replace(/[^a-z]/g, '').length >= 5).map((kw) => ({ kw, re: wordRe(fold(kw)) }));
  }
  find(text: string): string | null {
    const t = lower(text);
    for (const x of this.exact) if (x.re.test(t)) return x.kw;
    const f = fold(text);
    for (const x of this.folded) if (x.re.test(f)) return x.kw;
    return null;
  }
}

export class Policy {
  private readonly groups: { g: RestrictedGroup; msg: Matcher; prod: Matcher; cats: Set<string> }[];
  constructor(groups: RestrictedGroup[]) {
    this.groups = groups.map((g) => ({ g, msg: new Matcher([...g.messageKeywords, ...g.productKeywords]), prod: new Matcher(g.productKeywords), cats: new Set(g.categories.map((c) => fold(c))) }));
  }
  static load(file: string): Policy { return new Policy(Policy.readGroups(file)); }
  static readGroups(file: string): RestrictedGroup[] {
    const j = JSON.parse(fs.readFileSync(file, 'utf8')) as { restricted?: RestrictedGroup[] };
    return j.restricted ?? [];
  }
  static empty(): Policy { return new Policy([]); }

  get labels(): string[] { return this.groups.map((x) => x.g.label); }

  /** Chốt 1: tin khách. */
  checkMessage(text: string): PolicyHit | null {
    for (const { g, msg } of this.groups) { const m = msg.find(text); if (m) return { group: g.id, label: g.label, via: 'tin-khach', match: m }; }
    return null;
  }

  /** Sản phẩm thuộc nhóm cấm (theo danh mục hoặc tên). */
  checkProduct(p: Pick<Product, 'name' | 'categories'>): PolicyHit | null {
    for (const { g, prod, cats } of this.groups) {
      const cat = p.categories.find((c) => cats.has(fold(c)));
      if (cat) return { group: g.id, label: g.label, via: 'san-pham', match: `${p.name} (danh mục ${cat})` };
      const m = prod.find(p.name);
      if (m) return { group: g.id, label: g.label, via: 'san-pham', match: p.name };
    }
    return null;
  }

  /** Chốt 3: câu agent sắp gửi. */
  checkReply(text: string): PolicyHit | null {
    const h = this.checkMessage(text);
    return h ? { ...h, via: 'cau-tra-loi' } : null;
  }
}

export const describeHit = (h: PolicyHit) =>
  `Nhóm "${h.label}" (${h.via === 'tin-khach' ? 'tin khách có' : h.via === 'san-pham' ? 'khách hỏi sản phẩm' : 'câu trả lời nhắc tới'} "${h.match}"): bot dừng, chuyển sale xử lý tay.`;
