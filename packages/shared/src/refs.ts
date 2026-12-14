// "@ tham chiếu": chủ gõ @mã trong chat bot (vd "@bella-a ở @cop-xe-suv") để gọi một thứ đã lưu trong AIOS vào việc.
// Mở rộng được: mỗi loại dữ liệu (nhân vật, bối cảnh, sau này sản phẩm, giọng, mẫu…) là một nguồn ở server
// (apps/server/src/refs/registry.ts). Phần dùng chung ở đây: cách tạo mã @ và cách tách @ trong một đoạn chữ.

/** Mã @ không dấu từ tên: "Thiều Vân Anh" → "thieu-van-anh", "Cốp xe SUV, bãi đỗ tuyết" → "cop-xe-suv-bai-do-tuyet". */
export function refHandle(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Một chữ @ trong tin nhắn. kind có khi chủ ghi loại ("@boi-canh/cop-xe", "@[bối cảnh: Cốp xe]"). */
export interface RefMention {
  /** Nguyên văn trong tin nhắn, vd "@[Bella A]". */
  raw: string;
  /** Mã loại đã chuẩn hoá (refHandle), undefined nếu không ghi. */
  kind?: string;
  /** Phần tên/mã sau @ (chưa chuẩn hoá). */
  key: string;
}

// @[tên có dấu cách] hoặc @[loại: tên]; @loại/mã; @mã. Không bắt email (chữ ngay trước @) và handle mạng xã hội trong URL.
const MENTION_RE = /(^|[^\p{L}\p{N}_/.@])@(?:\[([^\]\n]{1,80})\]|([\p{L}\p{N}][\p{L}\p{N}_-]*(?:\/[\p{L}\p{N}][\p{L}\p{N}_-]*)?))/gu;

/** Tách mọi @ trong đoạn chữ, bỏ trùng (theo loại + mã chuẩn hoá), giữ thứ tự xuất hiện. */
export function parseMentions(text: string): RefMention[] {
  const out: RefMention[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(MENTION_RE)) {
    const raw = `@${m[2] !== undefined ? `[${m[2]}]` : m[3]}`;
    let kind: string | undefined;
    let key: string;
    if (m[2] !== undefined) {
      const i = m[2].indexOf(':');
      if (i > 0) { kind = refHandle(m[2].slice(0, i)); key = m[2].slice(i + 1).trim(); } else key = m[2].trim();
    } else {
      const parts = m[3]!.split('/');
      if (parts.length === 2) { kind = refHandle(parts[0]!); key = parts[1]!; } else key = parts[0]!;
    }
    if (!key) continue;
    const id = `${kind ?? ''}|${refHandle(key) || key.toLowerCase()}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ raw, kind: kind || undefined, key });
  }
  return out;
}

/** Một mục tham chiếu để gợi ý/hiển thị (ô gợi ý @, nút "Chép @mã"). */
export interface RefItem {
  kind: string;
  kindLabel: string;
  id: string;
  name: string;
  handle: string;
  /** Chuỗi để dán vào chat: "@bella-a", hoặc "@nhan-vat/bella-a" khi mã trùng với loại khác. */
  mention: string;
  summary: string;
  /** Ảnh nhỏ cho giao diện (đường dẫn API), nếu có. */
  thumbUrl: string | null;
}
