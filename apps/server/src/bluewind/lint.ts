// Bộ kiểm luật thương hiệu Bluewind (playbook mục 1.1 + Bước 5): bắt lời vi phạm trong thoại/kịch bản.
// Logic thuần: không đụng DB hay HTTP. So khớp trên bản đã bỏ dấu (bwFold), trả lại đoạn nguyên văn của bản gốc.
import {
  BW_BRAND_RULES,
  BW_CLIP_TRIM_SEC,
  BW_MAX_SCENES,
  BW_VIDEO_MAX_SEC,
  BW_VIDEO_MIN_SEC,
  bwFold,
  type BwLintIssue,
  type BwLintResult,
  type BwProduct,
  type BwScene,
} from '@aios/shared';

export interface LintOptions {
  product?: BwProduct | null;
  /** 'line' (mặc định): thoại, kiểm đủ luật. 'action': hành động/góc máy, chỉ kiểm luật cấm và mặc cảm (không kiểm giá/chính sách/dẫn truyện). */
  kind?: 'line' | 'action';
}

// ---------------------------------------------------------------- Gấp chữ có bản đồ vị trí

interface Folded {
  /** Bản NFC của chuỗi gốc (mọi vị trí tính trên bản này). */
  text: string;
  folded: string;
  /** starts[i] / ends[i]: đoạn [start, end) trong text của ký tự gốc sinh ra folded[i]. */
  starts: number[];
  ends: number[];
}

function foldWithMap(raw: string): Folded {
  const text = raw.normalize('NFC');
  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let idx = 0;
  for (const ch of text) {
    const f = bwFold(ch);
    for (let k = 0; k < f.length; k++) {
      folded += f[k];
      starts.push(idx);
      ends.push(idx + ch.length);
    }
    idx += ch.length;
  }
  return { text, folded, starts, ends };
}

/** Đoạn nguyên văn trong bản gốc ứng với folded[s, e). */
const original = (f: Folded, s: number, e: number): string => f.text.slice(f.starts[s] ?? 0, f.ends[e - 1] ?? f.text.length);

const isAlnum = (c: string | undefined): boolean => !!c && /[a-z0-9]/.test(c);

/** Mọi lần xuất hiện của needle (đã fold) trong folded, có biên từ hai đầu. */
function findAll(folded: string, needle: string): { s: number; e: number }[] {
  const out: { s: number; e: number }[] = [];
  if (!needle) return out;
  let from = 0;
  for (;;) {
    const i = folded.indexOf(needle, from);
    if (i < 0) break;
    const e = i + needle.length;
    if (!isAlnum(folded[i - 1]) && !isAlnum(folded[e])) out.push({ s: i, e });
    from = i + 1;
  }
  return out;
}

// ---------------------------------------------------------------- Đọc số chữ tiếng Việt (0–9.999.999)

const DIGIT_WORD: Record<string, number> = {
  mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9,
};
const NUMBER_WORDS = new Set([...Object.keys(DIGIT_WORD), 'tram', 'muoi', 'linh', 'le', 'nghin', 'ngan', 'trieu', 'ruoi']);
const isThousand = (t: string | undefined): boolean => t === 'nghin' || t === 'ngan';

/** Đọc một nhóm dưới nghìn bắt đầu ở tokens[i]: "sáu trăm chín mươi chín", "hai mươi mốt", "bốn trăm linh năm"... */
function readGroup(t: string[], i: number): { v: number; next: number } | null {
  let j = i;
  let v = 0;
  const d = DIGIT_WORD[t[j] ?? ''];
  const tensDigit = (): void => {
    const d2 = DIGIT_WORD[t[j] ?? ''];
    if (d2 !== undefined) { v += d2; j++; }
  };
  if (d !== undefined && t[j + 1] === 'tram') {
    v = d * 100;
    j += 2;
    if (t[j] === 'ruoi') return { v: v + 50, next: j + 1 };
    if (t[j] === 'linh' || t[j] === 'le') {
      const d2 = DIGIT_WORD[t[j + 1] ?? ''];
      if (d2 !== undefined) { v += d2; j += 2; }
    } else if (t[j] === 'muoi') {
      v += 10; j++; tensDigit();
    } else if (DIGIT_WORD[t[j] ?? ''] !== undefined) {
      const d2 = DIGIT_WORD[t[j] ?? ''] as number;
      if (t[j + 1] === 'muoi') { v += d2 * 10; j += 2; tensDigit(); }
      else { v += d2 * 10; j++; } // nói tắt: "hai trăm năm" = 250
    }
    return { v, next: j };
  }
  if (t[j] === 'muoi') { v = 10; j++; tensDigit(); return { v, next: j }; }
  if (d !== undefined) {
    if (t[j + 1] === 'muoi') { v = d * 10; j += 2; tensDigit(); return { v, next: j }; }
    return { v: d, next: j + 1 };
  }
  return null;
}

/** Đọc số chữ có đơn vị nghìn/triệu bắt đầu ở tokens[s]; trả giá trị và số token đã dùng. null nếu không phải số tiền. */
export function parseVietnameseMoneyWords(t: string[], s = 0): { value: number; used: number } | null {
  let i = s;
  let total = 0;
  const g = readGroup(t, i);
  if (!g) return null;
  i = g.next;
  if (t[i] === 'trieu') {
    total += g.v * 1_000_000;
    i++;
    if (t[i] === 'ruoi') { total += 500_000; i++; return { value: total, used: i - s }; }
    const g2 = readGroup(t, i);
    if (g2) {
      i = g2.next;
      if (isThousand(t[i])) {
        total += g2.v * 1000;
        i++;
        if (t[i] === 'ruoi') { total += 500; i++; }
        const g3 = readGroup(t, i);
        if (g3 && g3.v >= 100) { total += g3.v; i = g3.next; }
      } else if (g2.v < 10) total += g2.v * 100_000; // "hai triệu năm" = 2.500.000
      else total += g2.v * 1000;
    }
    return { value: total, used: i - s };
  }
  if (isThousand(t[i])) {
    total += g.v * 1000;
    i++;
    if (t[i] === 'ruoi') { total += 500; i++; }
    const g2 = readGroup(t, i);
    if (g2 && g2.v >= 100) { total += g2.v; i = g2.next; }
    return { value: total, used: i - s };
  }
  return null;
}

/** Đọc cả câu chữ tiếng Việt thành số tiền, vd "sáu trăm chín mươi chín nghìn" -> 699000. null nếu không đọc được. */
export function vietnameseWordsToVnd(phrase: string): number | null {
  const t = bwFold(phrase).match(/[a-z0-9]+/g) ?? [];
  const r = parseVietnameseMoneyWords(t, 0);
  return r && r.used === t.length ? r.value : null;
}

// ---------------------------------------------------------------- Nhận diện giá trong câu

interface PriceMention { value: number; match: string; s: number; e: number }

const UNIT_RE = '(nghin|ngan|trieu|dong|vnd|d|k|tr)';
const NUM_PRICE_RE = new RegExp(`(?<![a-z0-9.,])(\\d{1,3}(?:[.,]\\d{3})+|\\d+(?:[.,]\\d{1,2})?)\\s*${UNIT_RE}?(?![a-z0-9])`, 'g');
/** Số không đơn vị đi kèm danh từ này thì không phải tiền ("10.000 bước", "100.000 lượt xem"). */
const NON_PRICE_NOUN = /^\s*(buoc|nguoi|view|luot|doi|khach|like|follow|don|sao|chiec|lan|ngay|gio|phut|giay|met|km|m|cm|mm|kg|sp|san pham|nguoi theo doi)(?![a-z0-9])/;

function decimalOf(raw: string): number {
  return parseFloat(raw.replace(',', '.'));
}

function findPriceMentions(f: Folded): PriceMention[] {
  const out: PriceMention[] = [];
  const taken: [number, number][] = [];
  const free = (s: number, e: number): boolean => !taken.some(([a, b]) => s < b && e > a);
  const push = (value: number, s: number, e: number): void => {
    if (!free(s, e)) return;
    taken.push([s, e]);
    out.push({ value, match: original(f, s, e).trim(), s, e });
  };

  // Dạng số: 699.000đ, 699.000 đ, 699k, 699 nghìn, 699,000, 1,2 triệu
  for (const m of f.folded.matchAll(NUM_PRICE_RE)) {
    const raw = m[1] as string;
    const unit = m[2];
    const grouped = /^\d{1,3}([.,]\d{3})+$/.test(raw);
    const s = m.index as number;
    let e = s + m[0].length;
    // Cắt khoảng trắng thừa ở cuối khi không có đơn vị (regex \s* ăn trước lookahead).
    if (!unit) e = s + raw.length;
    let value: number | null = null;
    if (unit === 'nghin' || unit === 'ngan' || unit === 'k') {
      if (!grouped) value = Math.round(decimalOf(raw) * 1000);
    } else if (unit === 'trieu' || unit === 'tr') {
      if (!grouped) value = Math.round(decimalOf(raw) * 1_000_000);
    } else if (unit) {
      // đ / đồng / vnđ
      const n = grouped ? parseInt(raw.replace(/[.,]/g, ''), 10) : /^\d+$/.test(raw) ? parseInt(raw, 10) : NaN;
      if (n >= 1000) value = n;
    } else if (grouped) {
      const n = parseInt(raw.replace(/[.,]/g, ''), 10);
      if (n >= 100_000 && n <= 9_999_999 && !NON_PRICE_NOUN.test(f.folded.slice(e))) value = n;
    }
    if (value !== null && value >= 1000) push(value, s, e);
  }

  // Dạng chữ: "sáu trăm chín mươi chín nghìn"
  const toks: { w: string; s: number; e: number }[] = [];
  for (const m of f.folded.matchAll(/[a-z0-9]+/g)) toks.push({ w: m[0], s: m.index as number, e: (m.index as number) + m[0].length });
  let i = 0;
  while (i < toks.length) {
    if (!NUMBER_WORDS.has((toks[i] as { w: string }).w)) { i++; continue; }
    // Chuỗi từ số liền nhau (không bị dấu câu ngắt).
    let j = i;
    while (
      j + 1 < toks.length &&
      NUMBER_WORDS.has((toks[j + 1] as { w: string }).w) &&
      /^\s+$/.test(f.folded.slice((toks[j] as { e: number }).e, (toks[j + 1] as { s: number }).s))
    ) j++;
    const run = toks.slice(i, j + 1).map((x) => x.w);
    let advanced = false;
    for (let st = 0; st < run.length; st++) {
      const r = parseVietnameseMoneyWords(run, st);
      if (r && r.value >= 1000) {
        const s = (toks[i + st] as { s: number }).s;
        const e = (toks[i + st + r.used - 1] as { e: number }).e;
        push(r.value, s, e);
        i = i + st + r.used;
        advanced = true;
        break;
      }
    }
    if (!advanced) i = j + 1;
  }
  return out.sort((a, b) => a.s - b.s);
}

const fmtVnd = (n: number): string => `${n.toLocaleString('vi-VN')} đ`;

// ---------------------------------------------------------------- Kiểm một đoạn chữ

/** Lời dẫn truyện lọt vào thoại (playbook Bước 5): nhân vật sẽ đọc luôn cả phần dẫn. */
const NARRATION_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /(?<![a-z0-9])noi nho voi may(?![a-z0-9])/g, label: 'nói nhỏ với máy' },
  { re: /(?<![a-z0-9])(?:chi gai|em gai|ban cung phong|ban than|nhan vat|co gai|me|bo)\s+noi(?![a-z0-9])/g, label: 'người nói + "nói"' },
  // "…nói:" ở đầu câu: "Chị gái nói nhỏ với máy: ...", "Mẹ nói: ..."
  { re: /(?:^|[.!?\n]\s*)([^.!?\n:]{0,40}?(?<![a-z0-9])noi(?![a-z0-9])[^.!?\n:]{0,25}:)/g, label: '"… nói:" đầu câu' },
];

function lintOne(raw: string, opts: LintOptions): BwLintIssue[] {
  const f = foldWithMap(raw);
  const product = opts.product ?? null;
  const isLine = (opts.kind ?? 'line') === 'line';
  const issues: BwLintIssue[] = [];

  // (1) Luật thương hiệu có mẫu bắt
  const warrantyOk = !!product?.policy?.warrantyVi?.trim();
  const shippingOk = !!product?.policy?.shippingVi?.trim();
  const SHIPPING_PATTERNS = new Set(['freeship', 'free ship', 'mien phi van chuyen']);
  for (const rule of BW_BRAND_RULES) {
    if (rule.patterns.length === 0) continue;
    if (rule.id === 'khong-bao-hanh-doi' && warrantyOk) continue; // đã xác nhận trong khoá sản phẩm
    const patterns = [...rule.patterns].sort((a, b) => b.length - a.length);
    const used: [number, number][] = [];
    for (const p of patterns) {
      if (rule.id === 'khong-bia-khuyen-mai' && shippingOk && SHIPPING_PATTERNS.has(p)) continue;
      for (const { s, e } of findAll(f.folded, bwFold(p))) {
        if (used.some(([a, b]) => s < b && e > a)) continue;
        used.push([s, e]);
        issues.push({ rule: rule.id, severity: rule.severity, match: original(f, s, e), message: rule.rule, fix: rule.fix });
      }
    }
  }

  // (2) Cụm cấm riêng của sản phẩm
  if (product) {
    for (const phrase of product.bannedClaimsVi ?? []) {
      const needle = bwFold(phrase).trim();
      for (const { s, e } of findAll(f.folded, needle)) {
        issues.push({
          rule: 'ban-ra-bannedClaims',
          severity: 'error',
          match: original(f, s, e),
          message: `Cụm "${phrase}" nằm trong danh sách điều tuyệt đối không nói với sản phẩm này.`,
          fix: 'Bỏ cụm này hoặc đổi sang điều đã xác nhận trong khoá sản phẩm (allowedClaimsVi).',
        });
      }
    }
  }

  if (!isLine) return issues;

  // (3) Giá nhắc trong thoại khác giá đã xác nhận
  if (product && product.priceVnd) {
    for (const pm of findPriceMentions(f)) {
      if (pm.value !== product.priceVnd) {
        issues.push({
          rule: 'gia-sai',
          severity: 'error',
          match: pm.match,
          message: `Giá nhắc "${pm.match}" (${fmtVnd(pm.value)}) khác giá đã xác nhận của sản phẩm (${fmtVnd(product.priceVnd)}).`,
          fix: `Sửa đúng giá ${fmtVnd(product.priceVnd)}, hoặc cập nhật giá trong khoá sản phẩm nếu giá đã đổi.`,
        });
      }
    }
  }

  // (4) Bảo hành khi chưa xác nhận
  if (product && !warrantyOk) {
    for (const { s, e } of findAll(f.folded, 'bao hanh')) {
      issues.push({
        rule: 'bao-hanh-chua-xac-nhan',
        severity: 'error',
        match: original(f, s, e),
        message: 'Nhắc "bảo hành" nhưng chính sách bảo hành của sản phẩm chưa được xác nhận (policy.warrantyVi rỗng).',
        fix: 'Bỏ câu bảo hành, hoặc điền chính sách đã xác nhận vào khoá sản phẩm trước.',
      });
    }
  }

  // (5) "đổi size N ngày" không khớp chính sách
  if (product) {
    const policy = bwFold(product.policy?.sizeExchangeVi ?? '');
    const check = (s: number, e: number, n: string): void => {
      if (new RegExp(`(?<![0-9])${n}(?![0-9])`).test(policy)) return;
      issues.push({
        rule: 'doi-size-so-ngay',
        severity: 'warn',
        match: original(f, s, e),
        message: `Thoại hứa đổi size trong ${n} ngày nhưng chính sách đổi size đã xác nhận không ghi số ngày này.`,
        fix: 'Dùng đúng chính sách trong khoá sản phẩm (policy.sizeExchangeVi) hoặc bỏ số ngày.',
      });
    };
    const re1 = /doi\s+(?:size|co|so)[^.!?;\n]{0,40}?(\d{1,3})\s*ngay/g;
    const re2 = /(\d{1,3})\s*ngay[^.!?;\n]{0,25}?doi\s+(?:size|co|so)/g;
    for (const m of f.folded.matchAll(re1)) check(m.index as number, (m.index as number) + m[0].length, m[1] as string);
    for (const m of f.folded.matchAll(re2)) check(m.index as number, (m.index as number) + m[0].length, m[1] as string);
  }

  // (6) Lời dẫn truyện
  const seen: [number, number][] = [];
  for (const { re } of NARRATION_PATTERNS) {
    for (const m of f.folded.matchAll(re)) {
      // Nhóm bắt (nếu có) mới là đoạn dẫn; bỏ phần dấu câu đứng trước.
      const grp = m[1];
      const s = grp !== undefined ? (m.index as number) + m[0].indexOf(grp) : (m.index as number);
      const e = s + (grp ?? m[0]).length;
      if (seen.some(([a, b]) => s < b && e > a)) continue;
      seen.push([s, e]);
      issues.push({
        rule: 'dan-truyen',
        severity: 'error',
        match: original(f, s, e).trim(),
        message: 'Thoại còn lời dẫn truyện (kiểu "Chị gái nói nhỏ với máy: …"): nhân vật sẽ đọc luôn phần dẫn.',
        fix: 'Đổi thành lời nói trực tiếp của đúng người nói, bỏ phần dẫn; cảnh có 2 người nói thì tách thành 2 câu thoại riêng (playbook Bước 5).',
      });
    }
  }
  return issues;
}

/**
 * Kiểm một đoạn chữ. Sản phẩm không có (null) thì bỏ qua các luật cần ngữ cảnh sản phẩm (giá, bảo hành, đổi size, cụm cấm riêng).
 * Trạng thái sản phẩm (draft/còn conflict chưa giải quyết) KHÔNG phải lỗi của câu chữ: lint không báo, xem docs/BLUEWIND.md.
 */
export function lintText(text: string, opts: LintOptions = {}): BwLintResult {
  const issues = lintOne(text ?? '', opts);
  return { ok: !issues.some((i) => i.severity === 'error'), issues, checkedAt: new Date().toISOString() };
}

// ---------------------------------------------------------------- Kiểm cả kịch bản

const wordCount = (s: string): number => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const CTA_HINT = /(size|nghin|ngan|trieu|\d|mua|nhan|inbox|dat |link|gio hang|tu van|shop|chot|ib\b|dm\b)/;

export function lintScenes(scenes: BwScene[], opts: { product?: BwProduct | null } = {}): BwLintResult {
  const issues: BwLintIssue[] = [];
  const add = (rule: string, severity: 'error' | 'warn', match: string, message: string, fix: string): void => {
    issues.push({ rule, severity, match, message, fix });
  };

  // Số cảnh
  const n = scenes.length;
  if (n < 3 || n > BW_MAX_SCENES) {
    add('so-canh', 'error', String(n), `Kịch bản có ${n} cảnh: chỉ hợp lệ từ 3 đến ${BW_MAX_SCENES} cảnh (chuẩn là 5).`, 'Viết lại thành 5 cảnh, mỗi cảnh khoảng 10 giây.');
  } else if (n !== 5) {
    add('so-canh', 'warn', String(n), `Kịch bản có ${n} cảnh, chuẩn của playbook là 5 cảnh x ~10 giây.`, 'Nên dùng 5 cảnh để tổng thời lượng nằm trong 40–60 giây.');
  }

  scenes.forEach((scene, idx) => {
    const tag = `Cảnh ${scene.n ?? idx + 1}`;
    // Luật chữ trên thoại
    for (const it of lintOne(scene.line ?? '', { product: opts.product, kind: 'line' })) {
      issues.push({ ...it, message: `${tag}: ${it.message}` });
    }
    // Luật cấm/mặc cảm trên hành động
    for (const it of lintOne(scene.action ?? '', { product: opts.product, kind: 'action' })) {
      issues.push({ ...it, message: `${tag} (hành động): ${it.message}` });
    }
    // Cấu trúc thoại
    const line = (scene.line ?? '').trim();
    if (!line) {
      add('thieu-thoai', 'warn', '', `${tag}: chưa có thoại.`, 'Viết thoại 20–30 từ cho cảnh này (clip không có lời nếu bỏ trống).');
      return;
    }
    const w = wordCount(line);
    if (w > 45) {
      add('thoai-qua-dai', 'error', line, `${tag}: thoại ${w} từ, quá dài so với 10 giây: voice sẽ mất chữ.`, 'Rút xuống 20–30 từ (tối đa 40).');
    } else if (w > 40) {
      add('thoai-do-dai', 'warn', line, `${tag}: thoại ${w} từ, sát ngưỡng mất chữ (tốt nhất 12–40 từ).`, 'Rút gọn xuống dưới 40 từ.');
    } else if (w < 12) {
      add('thoai-do-dai', 'warn', line, `${tag}: thoại chỉ ${w} từ, hơi ngắn so với 10 giây (tốt nhất 12–40 từ).`, 'Bổ sung ý để lấp đủ nhịp cảnh, hoặc rút ngắn durationSec.');
    }
  });

  // Tổng thời lượng sau cắt
  if (n > 0) {
    const total = scenes.reduce((sum, s) => sum + Math.min(BW_CLIP_TRIM_SEC, s.durationSec ?? BW_CLIP_TRIM_SEC), 0);
    if (total < BW_VIDEO_MIN_SEC || total > BW_VIDEO_MAX_SEC) {
      add(
        'thoi-luong',
        'warn',
        `${total.toFixed(1)} s`,
        `Tổng thời lượng sau cắt khoảng ${total.toFixed(1)} giây, ngoài khoảng ${BW_VIDEO_MIN_SEC}–${BW_VIDEO_MAX_SEC} giây.`,
        total < BW_VIDEO_MIN_SEC ? 'Thêm cảnh hoặc kéo dài cảnh cuối.' : 'Bớt cảnh, hoặc tăng tốc nhẹ 1,05–1,11 lần khi nối.',
      );
    }
    // Cảnh chốt phải có giá/size/CTA
    const last = scenes[n - 1] as BwScene;
    const lastFold = bwFold(last.line ?? '');
    if ((last.line ?? '').trim() && !CTA_HINT.test(lastFold)) {
      add('thieu-cta', 'warn', last.line, `Cảnh ${last.n ?? n}: cảnh chốt chưa nhắc giá, size hay lời kêu gọi hành động.`, 'Chốt bằng giá, dải size và cách liên hệ shop (chỉ dùng thông tin đã xác nhận).');
    }
  }

  return { ok: !issues.some((i) => i.severity === 'error'), issues, checkedAt: new Date().toISOString() };
}
