// Đọc ngày, số tiền, tiêu đề cột và đoán nhóm từ file sao kê / sổ MISA. Hàm thuần, không đụng DB.
import type { KtCategory, KtImportMapping, KtTxSource } from '@aios/shared';
import { daysInMonth, p2 } from './util.js';

export type Cell = string | number | Date | null;

/** Chữ thường, bỏ dấu tiếng Việt, chỉ còn a-z0-9 và dấu cách. Chỉ dùng cho từ không nhập nhằng (thuế/thuê trùng "thue"). */
export function strip(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// ---------- ngày ----------

const validYmd = (y: number, m: number, d: number): string | null => {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return `${y}-${p2(m)}-${p2(d)}`;
};

/** Ngày dạng YYYY-MM-DD. Kiểu ngày Excel (UTC), số serial Excel, dd/mm/yyyy (ngày trước), yyyy-mm-dd, có thể kèm giờ. */
export function parseDate(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    return validYmd(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  }
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return null;
    if (Number.isInteger(v) && v >= 19900101 && v <= 21001231) return validYmd(Math.floor(v / 10000), Math.floor((v % 10000) / 100), v % 100);
    if (v >= 20000 && v < 80000) return parseDate(new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86_400_000));
    return null;
  }
  const s = String(v).trim();
  let m = /^(\d{1,4})[/\-.](\d{1,2})[/\-.](\d{1,4})(?:[ T,]+.*)?$/.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const c = Number(m[3]);
    if (m[1]!.length === 4) return validYmd(a, b, c);
    const y = m[3]!.length <= 2 ? (c < 70 ? 2000 + c : 1900 + c) : c;
    return validYmd(y, b, a);
  }
  m = /^(\d{4})(\d{2})(\d{2})(?:\D.*)?$/.exec(s);
  if (m) return validYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
}

// ---------- số tiền ----------

/** Số nguyên đồng (có thể âm). Hiểu 1.234.567 · 1,234,567 · 1.234.567,00 · 1 234 567 · -1.234 · (1.234). null nếu không phải số. */
export function parseAmount(v: unknown): number | null {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null;
  if (v instanceof Date) return null;
  let s = String(v).trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[\s  ]/g, '').replace(/vnđ|vnd|đ|₫/gi, '').replace(/^\+/, '');
  if (s.startsWith('-') || s.startsWith('−')) {
    neg = !neg;
    s = s.slice(1);
  } else if (s.endsWith('-')) {
    neg = !neg;
    s = s.slice(0, -1);
  }
  if (!s || !/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const dots = (s.match(/\./g) ?? []).length;
  const commas = (s.match(/,/g) ?? []).length;
  let norm: string;
  if (dots && commas) {
    const dec = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
    const th = dec === '.' ? ',' : '.';
    norm = s.split(th).join('').replace(dec, '.');
  } else if (dots > 1 || commas > 1) {
    norm = s.replace(/[.,]/g, '');
  } else if (dots === 1 || commas === 1) {
    const sep = dots ? '.' : ',';
    const [a, b] = s.split(sep) as [string, string];
    norm = b.length === 3 && a.length >= 1 && a.length <= 3 && a !== '0' ? a + b : `${a || '0'}.${b}`;
  } else {
    norm = s;
  }
  const n = Number(norm);
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  return neg ? -r : r;
}

// ---------- tiêu đề cột ----------

export type Role = 'date' | 'desc' | 'in' | 'out' | 'debit' | 'credit' | 'amount' | 'docNo' | 'account' | 'counterparty' | 'balance' | 'other';

export const cellText = (c: Cell | undefined): string => {
  if (c == null) return '';
  if (c instanceof Date) return parseDate(c) ?? '';
  return String(c).trim();
};

export function headerRole(raw: string): Role {
  const s = strip(raw);
  if (!s || s.length > 60) return 'other';
  if (/(^| )(so du|ton|balance|luy ke|du cuoi|du dau)( |$)/.test(s)) return 'balance';
  if (/doi ung/.test(s)) return 'account';
  if (/(^| )(so chung tu|so ct|so tham chieu|ma giao dich|ma gd|reference|ref|so hieu|so phieu|so but toan|so hoa don|trace)( |$)/.test(s)) return 'docNo';
  if (/(^| )(ten )?(doi tac|doi tuong|nguoi nop|nguoi nhan|nguoi chuyen|khach hang|nha cung cap|beneficiary)( |$)/.test(s)) return 'counterparty';
  if (/(^| )(ngay|date)( |$)/.test(s)) return 'date';
  if (/(^| )(mo ta|noi dung|dien giai|description|chi tiet|ly do|narrative|remark|details?)( |$)/.test(s)) return 'desc';
  if (/(^| )(tien vao|tien thu|so tien thu)( |$)|^thu$/.test(s)) return 'in';
  if (/(^| )(tien ra|tien chi|so tien chi)( |$)|^chi$/.test(s)) return 'out';
  if (/credit|ghi co|phat sinh co|(^| )co( |$)/.test(s)) return 'credit';
  if (/debit|ghi no|phat sinh no|(^| )no( |$)/.test(s)) return 'debit';
  if (/(^| )(so tien|amount|gia tri|tien)( |$)/.test(s)) return 'amount';
  return 'other';
}

export interface HeaderInfo {
  roles: Role[];
  names: string[];
  texts: string[];
}

/** Đọc một hàng tiêu đề; ô nào chưa nhận ra thì ghép với ô hàng trên (tiêu đề hai tầng "Số phát sinh" / "Nợ"). */
export function readHeader(grid: Cell[][], row: number, width: number): HeaderInfo {
  const cur = grid[row] ?? [];
  const above = row > 0 ? (grid[row - 1] ?? []) : [];
  const roles: Role[] = [];
  const names: string[] = [];
  const texts: string[] = [];
  for (let c = 0; c < width; c++) {
    const own = cellText(cur[c]);
    const up = cellText(above[c]);
    let role = headerRole(own);
    let text = own;
    if (role === 'other' && up && up.length <= 60 && !parseDate(up) && parseAmount(up) === null) {
      const combined = `${up} ${own}`.trim();
      const r2 = headerRole(combined);
      if (r2 !== 'other') {
        role = r2;
        text = combined;
      }
    }
    roles.push(role);
    texts.push(text);
    names.push(text || (up && !own ? up : '') || `Cột ${c + 1}`);
  }
  return { roles, names, texts };
}

const isMoney = (r: Role) => r === 'in' || r === 'out' || r === 'debit' || r === 'credit' || r === 'amount';

export function rowWidth(grid: Cell[][], from: number): number {
  let w = 0;
  for (let i = from; i < Math.min(grid.length, from + 40); i++) w = Math.max(w, grid[i]?.length ?? 0);
  return w;
}

/** Tìm hàng tiêu đề trong ~30 hàng đầu: có cột ngày và ít nhất một cột tiền. */
export function findHeaderRow(grid: Cell[][]): number | null {
  const width = rowWidth(grid, 0);
  for (let i = 0; i < Math.min(grid.length, 30); i++) {
    const { roles } = readHeader(grid, i, width);
    if (roles.includes('date') && roles.some(isMoney)) return i;
  }
  return null;
}

export function detectSource(texts: string[]): Exclude<KtTxSource, 'tay'> {
  return texts.some((t) => /doi ung|phat sinh|hach toan/.test(strip(t))) ? 'so-misa' : 'sao-ke';
}

function dateScore(text: string): number {
  const s = strip(text);
  if (/hach toan|giao dich|transaction|posting/.test(s)) return 3;
  if (/chung tu/.test(s)) return 1;
  if (/value/.test(s)) return 0;
  return 2;
}

/** Ghép cột theo vai. Sổ MISA: Nợ = tiền vào, Có = tiền ra (sổ 111/112). Sao kê ngân hàng: Ghi có = tiền vào, Ghi nợ = tiền ra. */
export function buildMapping(info: HeaderInfo, source: Exclude<KtTxSource, 'tay'>): KtImportMapping | null {
  const { roles, texts } = info;
  const first = (pred: (r: Role) => boolean): number | null => {
    const i = roles.findIndex(pred);
    return i < 0 ? null : i;
  };
  let date: number | null = null;
  let best = -1;
  roles.forEach((r, i) => {
    if (r !== 'date') return;
    const sc = dateScore(texts[i] ?? '');
    if (sc > best) {
      best = sc;
      date = i;
    }
  });
  if (date === null) return null;
  const inRole: Role = source === 'so-misa' ? 'debit' : 'credit';
  const outRole: Role = source === 'so-misa' ? 'credit' : 'debit';
  const inflow = first((r) => r === 'in' || r === inRole);
  const outflow = first((r) => r === 'out' || r === outRole);
  const amount = first((r) => r === 'amount');
  const useAmount = inflow === null && outflow === null;
  if (useAmount && amount === null) return null;
  return {
    date,
    description: first((r) => r === 'desc'),
    amount: useAmount ? amount : null,
    inflow,
    outflow,
    counterparty: first((r) => r === 'counterparty'),
    docNo: first((r) => r === 'docNo'),
    account: first((r) => r === 'account'),
  };
}

export const SUMMARY_RE =
  /^(cong phat sinh.*|tong cong|cong|tong|so du dau ky|so du cuoi ky|so du dau|so du cuoi|ton dau ky|ton cuoi ky|ton dau|ton cuoi|cong luy ke|luy ke)(\s*[:(].*)?$/;
export const isSummaryText = (t: string): boolean => SUMMARY_RE.test(strip(t));

// ---------- đoán nhóm ----------

type Dir = 'thu' | 'chi';
const FREE: KtCategory[] = ['chuyen-noi-bo', 'vay-von'];
const catDir = (c: KtCategory): 'thu' | 'chi' | 'both' => {
  if (c === 'doanh-thu' || c === 'thu-khac' || c === 'vay-von') return 'thu';
  if (c === 'chuyen-noi-bo' || c === 'chua-phan-loai') return 'both';
  return 'chi';
};

function byKeyword(direction: Dir, rawText: string): KtCategory | null {
  const t = rawText.normalize('NFC').toLowerCase();
  const s = strip(t);
  // Có dấu trước: "thuế" (thuế) khác "thuê" (thuê), bỏ dấu cả hai đều thành "thue".
  if (t.includes('thuế')) return 'thue-phi';
  if (t.includes('thuê')) return 'thue-van-phong';
  if (/(^| )(nop thue|thue (gtgt|tncn|tndn|mon bai)|kho bac|nsnn|ngan sach)( |$)|bhxh|bhyt|bhtn|kinh phi cong doan/.test(s)) return 'thue-phi';
  if (/(^| )thue (nha|van phong|mat bang|vp|kho|xuong)( |$)/.test(s)) return 'thue-van-phong';
  if (/(^| )(phi (duy tri|chuyen khoan|sms|quan ly tai khoan|dich vu ngan hang|giao dich)|phi tn)( |$)/.test(s)) return 'thue-phi';
  if (/(^| )(chuyen noi bo|chuyen khoan noi bo|rut tien mat|nop tien mat|chuyen tien giua)( |$)/.test(s)) return 'chuyen-noi-bo';
  if (t.includes('lương') || t.includes('thưởng') || /luong|(^| )(tam ung luong|payroll|salary)( |$)/.test(s)) return 'luong';
  if (/facebook|(^| )fb ads|google ads|tiktok|(^| )meta( |$)|(^| )ads( |$)|quang cao|zalo ads|youtube ads/.test(s)) return 'quang-cao';
  if (/openai|anthropic|canva|chatgpt|hosting|ten mien|(^| )(domain|vps|aws|github|notion|vercel|cloudflare|midjourney|elevenlabs|capcut|zoom|slack|workspace)( |$)|phan mem/.test(s)) return 'cong-cu';
  if (direction === 'thu') {
    if (/lai tien gui|lai suat|tien lai|hoan tien|hoan thue/.test(s)) return 'thu-khac';
    if (/(^| )(vay|giai ngan|gop von|von gop)( |$)/.test(s)) return 'vay-von';
  } else {
    if (/(^| )(tra no vay|tra goc|tra lai vay|tra no ngan hang)( |$)/.test(s)) return 'vay-von';
    if (/nha cung cap|(^| )(ncc|ctv|cong tac vien|doi tac)( |$)/.test(s)) return 'gia-von';
  }
  return null;
}

export function guessCategory(i: { direction: Dir; account?: string; description?: string; counterparty?: string }): KtCategory {
  const text = `${i.description ?? ''} ${i.counterparty ?? ''}`;
  const acc = /\d{3,}/.exec(i.account ?? '')?.[0] ?? '';
  let cat: KtCategory | null = null;
  if (acc) {
    if (acc.startsWith('334')) cat = 'luong';
    else if (acc.startsWith('333') || acc === '3383' || acc === '3384' || acc === '3386' || /^338[346]/.test(acc)) cat = 'thue-phi';
    else if (acc.startsWith('131') || acc.startsWith('511')) cat = 'doanh-thu';
    else if (acc.startsWith('515') || acc.startsWith('711')) cat = 'thu-khac';
    else if (acc.startsWith('331')) cat = 'gia-von';
    else if (acc.startsWith('341')) cat = 'vay-von';
    else if (/^11[123]/.test(acc)) cat = 'chuyen-noi-bo';
    else if (acc.startsWith('641') || acc.startsWith('642')) cat = byKeyword(i.direction, text) ?? 'chi-khac';
  }
  if (!cat) cat = byKeyword(i.direction, text);
  if (cat && !FREE.includes(cat)) {
    const d = catDir(cat);
    if (d !== 'both' && d !== i.direction) cat = null;
  }
  return cat ?? (i.direction === 'thu' ? 'doanh-thu' : 'chua-phan-loai');
}
