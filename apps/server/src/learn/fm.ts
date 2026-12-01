// Đọc / sửa frontmatter YAML và khối máy quản lý của ghi chú. Phần thân ngoài khối là của chủ, giữ nguyên từng byte.
import YAML from 'yaml';

const FM = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

export interface Parsed {
  data: Record<string, unknown>;
  body: string;
  hasFrontmatter: boolean;
}

export function parseNote(text: string): Parsed {
  const m = FM.exec(text);
  if (!m) return { data: {}, body: text, hasFrontmatter: false };
  let data: Record<string, unknown> = {};
  try {
    const v = YAML.parse(m[1]!);
    if (v && typeof v === 'object' && !Array.isArray(v)) data = v as Record<string, unknown>;
  } catch {
    /* frontmatter hỏng: coi như không có khoá nào, vẫn giữ nguyên chữ */
  }
  return { data, body: text.slice(m[0].length), hasFrontmatter: true };
}

export function buildNote(data: Record<string, unknown>, body: string): string {
  return `---\n${YAML.stringify(data, { lineWidth: 0 })}---\n${body}`;
}

/** Đặt (hoặc xoá, khi giá trị undefined) các khoá trong frontmatter; khoá khác, thứ tự, chú thích giữ nguyên. Thân không đổi. */
export function setKeys(text: string, patch: Record<string, unknown>): string {
  const m = FM.exec(text);
  if (!m) return buildNote(Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)), text);
  const doc = YAML.parseDocument(m[1]!);
  if (doc.errors.length) return text;
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) doc.delete(k);
    else doc.set(k, v);
  }
  const head = doc.toString({ lineWidth: 0 }).replace(/\n$/, '');
  return `---\n${head}\n---\n${text.slice(m[0].length)}`;
}

const begin = (name: string) => `<!-- aios:begin ${name} -->`;
const end = (name: string) => `<!-- aios:end ${name} -->`;

/** Thay nội dung giữa hai dấu của khối `name`. Không có khối thì thêm vào cuối. Phần ngoài khối không đổi. */
export function setBlock(text: string, name: string, content: string): string {
  const b = text.indexOf(begin(name));
  const e = b === -1 ? -1 : text.indexOf(end(name), b);
  const inner = content.replace(/\n$/, '');
  if (b === -1 || e === -1) return `${text}${text.endsWith('\n') || !text ? '' : '\n'}\n${begin(name)}\n${inner}\n${end(name)}\n`;
  return `${text.slice(0, b)}${begin(name)}\n${inner}\n${text.slice(e)}`;
}
