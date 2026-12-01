// Hàm nhỏ quanh các lượt chạy bot một vòng (lời tổng kết tuần, đề xuất bài học, kiểu mở đầu của bản nháp).

/** Đối tượng JSON đầu tiên trong câu trả lời của bot (có thể nằm trong khối code hay sau một câu dẫn). */
export function firstJsonObject(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const src = fenced ? fenced[1]! : text;
  const start = src.indexOf('{');
  if (start === -1) return undefined;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i]!;
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) {
      try {
        return JSON.parse(src.slice(start, i + 1));
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** Một dòng chữ của bot đưa vào ghi chú: không xuống dòng, không chú thích HTML hay dấu máy quản lý, cắt gọn. */
export function cleanLine(v: unknown, max = 300): string {
  if (typeof v !== 'string') return '';
  const s = v.replace(/<!--[\s\S]*?-->/g, '').replace(/<\/?aios[^>]*>/gi, '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** Cách chạy bot vai trò `noi-dung`; test thay bằng bản giả. Trả chữ hoặc lỗi. */
export type RunBot = (input: { system: string; prompt: string }) => Promise<{ ok: true; text: string } | { ok: false; error: string }>;
