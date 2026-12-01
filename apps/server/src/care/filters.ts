// Bộ lọc rẻ chạy trước khi gọi bot (không tốn lượt GenBot).

/** Bỏ dấu, hạ chữ thường, đ -> d. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
}

const NOISE = new Set([
  'ok', 'oke', 'okay', 'okie', 'o k', 'da', 'vang', 'uh', 'um', 'uk', 'u', 'a', 'o', 'ừ', 'dạ', 'vâng',
  'da vang', 'da ok', 'ok ban', 'ok nha', 'ok a', 'da a', 'thanks', 'thank', 'thank you', 'cam on', 'cam on ban', 'cam on shop',
  'cam on a', 'cam on nhe', 'hi', 'alo',
]);

/** Tin chỉ có "ok", "dạ", emoji ngắn, dấu câu… */
export function isNoise(text: string): boolean {
  const t = fold(text).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (t === '') return true; // chỉ emoji/dấu câu (👍, 😊, "...")
  return NOISE.has(t);
}

const OPTOUT = [
  'dung nhan nua', 'dung nhan tin', 'khong nhan nua', 'ngung nhan', 'het nhan', 'khong muon nhan tin', 'dung lien he',
  'dung quay roi', 'huy nhan tin', 'unsubscribe',
];
export function isOptOut(text: string): boolean {
  const t = fold(text).replace(/\s+/g, ' ');
  return OPTOUT.some((p) => t.includes(p)) || /\bstop\b/.test(t);
}

export function matchesHandoff(text: string, keywords: string[]): boolean {
  const t = fold(text);
  return keywords.some((k) => k.trim() !== '' && t.includes(fold(k.trim())));
}
