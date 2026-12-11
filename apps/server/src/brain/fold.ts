// Bỏ dấu tiếng Việt (và Latin nói chung) để tìm kiếm: "Đại lý" → "dai ly". Dùng chung cho JS (câu truy vấn) và
// Postgres (hàm aios_fold trong migration 0005, sinh từ FOLD_FROM/FOLD_TO dưới đây) — hai bên phải bỏ dấu giống hệt.
// Đổi từng ký tự một → độ dài chuỗi (theo code point, dạng NFC) không đổi, nên vị trí trong bản bỏ dấu khớp bản gốc.

function build(): { from: string; to: string } {
  let from = '';
  let to = '';
  const ranges: [number, number][] = [[0xc0, 0x24f], [0x1e00, 0x1eff]];
  for (const [a, b] of ranges) {
    for (let cp = a; cp <= b; cp++) {
      const c = String.fromCodePoint(cp);
      const base = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
      if (base.length === 1 && /[a-z]/.test(base) && base !== c) {
        from += c;
        to += base;
      }
    }
  }
  for (const [c, b] of [['đ', 'd'], ['Đ', 'd']] as const) {
    from += c;
    to += b;
  }
  for (let cp = 0x41; cp <= 0x5a; cp++) {
    from += String.fromCodePoint(cp);
    to += String.fromCodePoint(cp + 32);
  }
  return { from, to };
}

export const { from: FOLD_FROM, to: FOLD_TO } = build();
const MAP = new Map([...FOLD_FROM].map((c, i) => [c, [...FOLD_TO][i]!]));

export function fold(s: string): string {
  let out = '';
  for (const c of s.normalize('NFC')) out += MAP.get(c) ?? c;
  return out;
}
