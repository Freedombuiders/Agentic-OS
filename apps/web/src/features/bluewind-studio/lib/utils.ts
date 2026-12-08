export { cn } from "@/lib/utils";

const nf = new Intl.NumberFormat("vi-VN");
export const fmt = (n: number, digits = 0) =>
  new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
export const int = (n: number) => nf.format(Math.round(n));

/** Tiền: 1.234.000.000 → "1,23 tỷ"; 45.300.000 → "45,3 tr"; 699.000 → "699k" */
export function money(n: number, opts: { short?: boolean } = {}) {
  const a = Math.abs(n);
  if (a >= 1e9) return `${fmt(n / 1e9, 2)} tỷ`;
  if (a >= 1e6) return `${fmt(n / 1e6, a >= 1e8 ? 0 : 1)}${opts.short ? "tr" : " tr"}`;
  if (a >= 1e3) return `${fmt(n / 1e3, 0)}k`;
  return int(n);
}
export const vnd = (n: number) => `${int(n)}đ`;

/** Lượt xem: 1.240.000 → "1,24M"; 38.400 → "38,4K" */
export function compact(n: number) {
  const a = Math.abs(n);
  if (a >= 1e6) return `${fmt(n / 1e6, a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${fmt(n / 1e3, a >= 1e5 ? 0 : 1)}K`;
  return int(n);
}
export const pct = (n: number, d = 1) => `${fmt(n, d)}%`;
export const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
