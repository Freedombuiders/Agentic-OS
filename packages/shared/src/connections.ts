import { z } from 'zod';

// Kết nối (học từ Javis OS, MIT): nối một lần ở AIOS, mọi bot GenBot dùng được qua MCP "aios".
// Connector = MẪU (catalog: url/lệnh, cách đăng nhập, các bước hướng dẫn). Connection = MỘT tài khoản chủ đã nối.
// Quyền chặn bằng code ở hub, không chỉ dặn trong prompt. Thiết kế: docs/KET-NOI.md.

// ---------- Quyền ----------

export const CONNECTION_PERMS = ['readonly', 'draft', 'full'] as const;
export const connectionPermSchema = z.enum(CONNECTION_PERMS);
export type ConnectionPerm = z.infer<typeof connectionPermSchema>;

export const CONNECTION_PERM_LABELS: Record<ConnectionPerm, { label: string; hint: string }> = {
  readonly: { label: 'Chỉ đọc', hint: 'Bot chỉ xem dữ liệu. Mọi thao tác tạo, sửa, gửi, xoá đều bị chặn.' },
  draft: { label: 'Ghi nháp', hint: 'Bot được tạo và sửa dữ liệu thường. Vẫn chặn gửi tin, đăng bài, xoá, tiền bạc.' },
  full: { label: 'Toàn quyền', hint: 'Bot làm thật: gửi, đăng, xoá, thanh toán. Chỉ bật khi bạn hiểu rủi ro.' },
};

/** Nhóm của một tool: read = chỉ đọc, write = ghi dữ liệu thường, danger = gửi/xoá/tiền/chạy lệnh hoặc không rõ. */
export const TOOL_CLASSES = ['read', 'write', 'danger'] as const;
export type ToolClass = (typeof TOOL_CLASSES)[number];

export const TOOL_CLASS_LABELS: Record<ToolClass, string> = { read: 'Đọc', write: 'Ghi', danger: 'Nguy hiểm' };

export interface ToolMeta {
  read?: string[];
  write?: string[];
  danger?: string[];
}

export interface ToolAnnotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
  title?: string;
}

const READ_WORDS = new Set([
  'get', 'list', 'search', 'find', 'read', 'fetch', 'query', 'retrieve', 'describe', 'view', 'count', 'lookup', 'download',
  'export', 'show', 'check', 'status', 'preview', 'resolve', 'browse', 'inspect', 'whoami', 'me', 'docs', 'doc', 'help',
  'info', 'stats', 'analytics', 'report', 'summarize', 'summary', 'explain', 'validate', 'diff', 'compare', 'ping',
]);
const WRITE_WORDS = new Set([
  'create', 'update', 'add', 'edit', 'set', 'patch', 'upsert', 'move', 'rename', 'write', 'save', 'upload', 'comment',
  'tag', 'label', 'assign', 'mark', 'insert', 'append', 'draft', 'duplicate', 'copy', 'link', 'attach', 'generate',
  'new', 'make', 'build', 'reply', 'react', 'star', 'pin', 'unpin', 'resize', 'convert', 'import', 'sync',
]);
const DANGER_WORDS = new Set([
  'delete', 'remove', 'destroy', 'drop', 'send', 'publish', 'pay', 'charge', 'refund', 'transfer', 'purge', 'execute',
  'exec', 'run', 'deploy', 'cancel', 'invite', 'revoke', 'merge', 'push', 'bash', 'shell', 'terminal', 'trash', 'wipe',
  'kill', 'terminate', 'broadcast', 'email', 'sms', 'post', 'tweet', 'withdraw', 'payout', 'invoice', 'subscribe',
  'unsubscribe', 'ban', 'block', 'archive', 'reset', 'rollback', 'restore', 'approve', 'reject', 'submit', 'order', 'buy',
]);

/** Tách tên tool thành từ thường: `createPage`, `notion-create-pages`, `COMPOSIO_SEARCH_TOOLS` → ['create','page'…]. */
export function toolWords(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .map((w) => w.toLowerCase())
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('status') ? w.slice(0, -1) : w));
}

/**
 * Phân loại một tool. Thứ tự: danh sách khai trong catalog > chú thích MCP (readOnlyHint/destructiveHint) > tên tool.
 * Không đoán được thì là danger (mặc định an toàn: chỉ Toàn quyền mới gọi được).
 */
export function classifyTool(name: string, annotations?: ToolAnnotations | null, meta?: ToolMeta | null): ToolClass {
  if (meta?.danger?.includes(name)) return 'danger';
  if (meta?.write?.includes(name)) return 'write';
  if (meta?.read?.includes(name)) return 'read';
  if (annotations?.destructiveHint === true) return 'danger';
  if (annotations?.readOnlyHint === true) return 'read';
  const words = toolWords(name);
  if (words.some((w) => DANGER_WORDS.has(w))) return 'danger';
  const hasWrite = words.some((w) => WRITE_WORDS.has(w));
  if (words.some((w) => READ_WORDS.has(w)) && !hasWrite) return 'read';
  if (hasWrite) return 'write';
  // Chú thích nói rõ "không chỉ đọc, không phá huỷ" mà tên lạ: coi là ghi thường.
  if (annotations?.readOnlyHint === false && annotations?.destructiveHint === false) return 'write';
  return 'danger';
}

/**
 * Nhóm của một hành động bên trong tool cổng, dạng `<APP>_<ĐỘNG TỪ>_<…>` (vd GMAIL_FETCH_EMAILS, GOOGLESHEETS_BATCH_UPDATE).
 * Bỏ tên app, lấy động từ ĐẦU TIÊN nhận ra (danh từ như EMAILS không tính). Không nhận ra động từ nào = danger.
 */
export function actionClass(slug: string): ToolClass {
  for (const w of toolWords(slug).slice(1)) {
    if (DANGER_WORDS.has(w) && !READ_WORDS.has(w)) return 'danger';
    if (WRITE_WORDS.has(w)) return 'write';
    if (READ_WORDS.has(w)) return 'read';
  }
  return 'danger';
}

/** Quyền có cho phép nhóm tool này không. */
export function permAllows(perm: ConnectionPerm, cls: ToolClass): boolean {
  if (perm === 'full') return true;
  if (perm === 'draft') return cls !== 'danger';
  return cls === 'read';
}

// ---------- Catalog (mẫu) ----------

export const CONNECTOR_CATEGORIES = ['ung-dung', 'email', 'cong-viec', 'van-phong', 'marketing', 'sang-tao', 'ban-hang', 'du-lieu', 'lap-trinh'] as const;
export type ConnectorCategory = (typeof CONNECTOR_CATEGORIES)[number];
export const CONNECTOR_CATEGORY_LABELS: Record<ConnectorCategory, string> = {
  'ung-dung': 'Kho ứng dụng',
  email: 'Email',
  'cong-viec': 'Công việc',
  'van-phong': 'Văn phòng',
  marketing: 'Marketing',
  'sang-tao': 'Sáng tạo',
  'ban-hang': 'Bán hàng & TMĐT',
  'du-lieu': 'Thu thập dữ liệu',
  'lap-trinh': 'Lập trình',
};

/** none = mở sẵn; apikey = dán key; oauth = bấm Kết nối rồi đăng nhập trên trang dịch vụ (tự đăng ký app, không tạo key). */
export const CONNECTOR_AUTH_TYPES = ['none', 'apikey', 'oauth'] as const;
export type ConnectorAuthType = (typeof CONNECTOR_AUTH_TYPES)[number];

export interface ConnectorField {
  key: string;
  label: string;
  placeholder?: string;
  /** Ẩn khi gõ (mặc định true với apikey). */
  secret?: boolean;
  optional?: boolean;
  /** Gắn vào request dạng header: "Authorization: Bearer {api_key}". {key} thay bằng giá trị ô. */
  header?: string;
  /** stdio: tên biến môi trường nhận giá trị ô. */
  env?: string;
}

export interface ConnectorStep {
  text: string;
  link?: string;
  linkLabel?: string;
}

export interface ConnectorTemplate {
  id: string;
  name: string;
  /** Tên miền để lấy logo (vd notion.so). Giao diện tự vẽ chữ cái đầu nếu không có. */
  domain?: string;
  /** Màu nền ô logo khi vẽ chữ cái (hex). */
  color?: string;
  category: ConnectorCategory;
  /** Một câu: nối xong bot làm được gì. */
  tagline: string;
  description: string;
  status: 'ready' | 'beta';
  transport: 'http' | 'stdio' | 'email';
  url?: string;
  command?: string;
  args?: string[];
  auth: {
    type: ConnectorAuthType;
    fields?: ConnectorField[];
    /** oauth: scope muốn xin. Bỏ trống = theo máy chủ gợi ý. */
    scopes?: string[];
  };
  steps?: ConnectorStep[];
  docsUrl?: string;
  defaultPerm: ConnectionPerm;
  /** Phân loại tool khai tay (đè suy luận theo tên). */
  toolMeta?: ToolMeta;
  /**
   * Tool "cổng" chạy nhiều hành động bên trong (vd COMPOSIO_MULTI_EXECUTE_TOOL): phân loại theo từng hành động trong tham số
   * lúc gọi, không theo tên tool. args[items][i][key] là tên hành động; nhóm nặng nhất quyết định. Tool này được liệt kê
   * với mọi mức quyền (vì có thể chỉ đọc), quyền kiểm ở lúc gọi.
   */
  argRules?: { tool: string; items: string; key: string }[];
  /**
   * Tool chỉ đọc gọi thử khi nối và khi kiểm tra. Dùng cho máy chủ cho xem tools/list mà không cần key (vd 79AI):
   * không gọi thử thì key sai vẫn báo "Đang chạy". Tool trả isError = key sai.
   */
  checkTool?: string;
  /** Cảnh báo hiện trước khi nối và khi nâng Toàn quyền. */
  risk?: string;
  /** Yêu cầu trên máy (vd "Node.js 20+"). */
  requires?: string;
}

// ---------- Connection (tài khoản đã nối) ----------

export const CONNECTION_STATUSES = ['ok', 'needs_signin', 'error', 'unknown', 'disabled'] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];
export const CONNECTION_STATUS_LABELS: Record<ConnectionStatus, string> = {
  ok: 'Đang chạy',
  needs_signin: 'Cần đăng nhập',
  error: 'Lỗi',
  unknown: 'Chưa kiểm tra',
  disabled: 'Đang tắt',
};

export interface ConnectionTool {
  name: string;
  /** Tên bot thấy qua MCP aios: <slug>__<tool>. */
  hubName: string;
  title?: string;
  description?: string;
  cls: ToolClass;
  /** Quyền hiện tại có cho gọi không (và không bị chặn tay). */
  allowed: boolean;
  blocked: boolean;
}

export interface Connection {
  id: string;
  /** null = tự thêm bằng link/cấu hình. */
  connectorId: string | null;
  /** Tên hiển thị, vd "Notion". */
  name: string;
  /** Tên tài khoản tự nhận diện (email, workspace, tên server). */
  accountLabel: string | null;
  /** Tiền tố tool trong hub, duy nhất, [a-z0-9_]{1,24}. */
  slug: string;
  transport: ConnectorTemplate['transport'];
  url: string | null;
  command: string | null;
  args: string[];
  authType: ConnectorAuthType;
  perm: ConnectionPerm;
  enabled: boolean;
  isDefault: boolean;
  blockedTools: string[];
  status: ConnectionStatus;
  lastError: string | null;
  checkedAt: string | null;
  toolCount: number;
  /** Số tool bot đang gọi được (theo quyền, trừ tool bị chặn). */
  allowedCount: number;
  /** oauth: token hết hạn lúc nào (ISO), null = không rõ / không hết hạn. */
  expiresAt: string | null;
  /** Tên các ô bí mật đã lưu (không trả giá trị). */
  savedFields: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ConnectionCall {
  id: number;
  connectionId: string;
  tool: string;
  cls: ToolClass;
  allowed: boolean;
  ok: boolean;
  error: string | null;
  ms: number;
  by: string;
  at: string;
}

// ---------- Dò link ----------

/** open = máy chủ mở, lưu là chạy; oauth = cần đăng nhập; key = cần một API key; unknown = không đoán được. */
export const PROBE_KINDS = ['open', 'oauth', 'key', 'unknown'] as const;
export type ProbeKind = (typeof PROBE_KINDS)[number];

export interface ProbeResult {
  ok: boolean;
  kind: ProbeKind;
  /** Tên gợi ý: serverInfo.title/name, không có thì lấy từ tên miền. */
  name: string;
  status: number;
  error: string;
}

export const probeInputSchema = z.object({
  url: z.string().trim().min(1).max(2000),
  key: z.string().trim().max(4000).optional(),
});

// ---------- API ----------

/** Chỉ một người nhận. Địa chỉ gửi luôn lấy từ kết nối do quản trị cấu hình. */
export const emailAddressSchema = z.email().max(254);
export const emailMessageSchema = z.strictObject({
  to: emailAddressSchema,
  subject: z.string().trim().min(1).max(200).regex(/^[^\r\n\0]+$/),
  text: z.string().trim().min(1).max(20_000).regex(/^[^\0]+$/),
});
export type EmailMessage = z.infer<typeof emailMessageSchema>;

const headerMapSchema = z.record(z.string().trim().min(1).max(100), z.string().max(8000));

export const connectionCreateSchema = z.object({
  /** Mẫu trong catalog; bỏ trống = tự thêm. */
  connectorId: z.string().max(60).optional(),
  name: z.string().trim().max(80).optional(),
  /** Giá trị các ô của mẫu (key → value). */
  fields: z.record(z.string().max(60), z.string().max(8000)).optional(),
  perm: connectionPermSchema.optional(),
  /** Tự thêm: */
  transport: z.enum(['http', 'stdio']).optional(),
  url: z.string().trim().max(2000).optional(),
  command: z.string().trim().max(500).optional(),
  args: z.array(z.string().max(2000)).max(50).optional(),
  headers: headerMapSchema.optional(),
  env: headerMapSchema.optional(),
  /** Một API key dán vào ô duy nhất (sau khi dò ra kind=key): gửi `Authorization: Bearer <key>`. */
  apiKey: z.string().trim().max(4000).optional(),
  /** Gốc trang đang mở (window.location.origin) để dựng địa chỉ quay về sau khi đăng nhập OAuth. */
  redirectBase: z.string().trim().max(200).optional(),
});
export type ConnectionCreateInput = z.infer<typeof connectionCreateSchema>;

export const connectionUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  perm: connectionPermSchema.optional(),
  enabled: z.boolean().optional(),
  isDefault: z.boolean().optional(),
  blockedTools: z.array(z.string().max(200)).max(500).optional(),
  /** Thay key: chỉ gửi ô muốn đổi; ô trống giữ giá trị cũ. */
  fields: z.record(z.string().max(60), z.string().max(8000)).optional(),
  url: z.string().trim().max(2000).optional(),
  command: z.string().trim().max(500).optional(),
  args: z.array(z.string().max(2000)).max(50).optional(),
  headers: headerMapSchema.optional(),
  env: headerMapSchema.optional(),
  /** Custom HTTP: cập nhật API key (Authorization: Bearer). Chuỗi rỗng = xoá key đã lưu. */
  apiKey: z.string().trim().max(4000).optional(),
});
export type ConnectionUpdateInput = z.infer<typeof connectionUpdateSchema>;

/** Kết quả tạo/kết nối lại: cần đăng nhập thì có signInUrl để mở cửa sổ. */
export interface ConnectionSaveResult {
  connection: Connection;
  signInUrl: string | null;
  /** Lời nhắn cho chủ (vd "Đã nối Notion: 14 công cụ"). */
  message: string;
}

export interface ConnectionsOverview {
  connections: Connection[];
  /** MCP aios đã đăng ký vào GenBot chưa (để nhắc chủ). */
  genbotLinked: boolean | null;
}

// ---------- Đọc cấu hình dán vào ----------

/** Bản nháp form từ một cục văn bản dán vào. */
export interface PasteDraft {
  name: string;
  transport: 'http' | 'stdio';
  url: string;
  command: string;
  args: string[];
  headers: Record<string, string>;
  env: Record<string, string>;
}

/** Header mà nhà cung cấp hay dùng để nhận key, làm gợi ý cho ô tên header. */
export const HEADER_SUGGESTIONS = ['Authorization', 'x-api-key', 'x-consumer-api-key', 'api-key', 'X-Auth-Token'];

const HOST_PREFIXES = ['www.', 'mcp.', 'api.', 'connect.'];

/** Tên dễ đọc từ link: `https://mcp.context7.com/mcp` → `context7.com`. */
export function nameFromUrl(url: string): string {
  try {
    let host = new URL(url.trim()).hostname.toLowerCase();
    for (const p of HOST_PREFIXES) {
      if (host.startsWith(p) && host.split('.').length > 2) {
        host = host.slice(p.length);
        break;
      }
    }
    return host;
  } catch {
    return '';
  }
}

/** `Bearer <key>` dù chủ dán key trần hay dán cả "Bearer xxx". "" nếu trống. */
export function bearerValue(key: string | undefined | null): string {
  let k = (key ?? '').trim();
  if (/^bearer\s+/i.test(k)) k = k.replace(/^bearer\s+/i, '').trim();
  return k ? `Bearer ${k}` : '';
}

/** Tách một dòng lệnh thành tham số, tôn trọng nháy đơn/kép và dấu \ xuống dòng. */
export function splitCommand(s: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q: string | null = null;
  let has = false;
  const src = s.replace(/\\\r?\n/g, ' ');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (q) {
      if (ch === q) q = null;
      else if (ch === '\\' && q === '"' && i + 1 < src.length && (src[i + 1] === '"' || src[i + 1] === '\\')) cur += src[++i];
      else cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      q = ch;
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || cur) out.push(cur);
      cur = '';
      has = false;
    } else {
      cur += ch;
      has = true;
    }
  }
  if (has || cur) out.push(cur);
  return out;
}

function parseHeaderLine(h: string): [string, string] | null {
  const i = h.indexOf(':');
  if (i <= 0) return null;
  const k = h.slice(0, i).trim();
  const v = h.slice(i + 1).trim();
  return k ? [k, v] : null;
}

function isUrl(s: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(s);
}

function emptyDraft(): PasteDraft {
  return { name: '', transport: 'http', url: '', command: '', args: [], headers: {}, env: {} };
}

function fromServerObject(name: string, o: Record<string, unknown>): PasteDraft | null {
  const d = emptyDraft();
  d.name = name;
  const url = typeof o.url === 'string' ? o.url : typeof o.serverUrl === 'string' ? o.serverUrl : typeof o.httpUrl === 'string' ? o.httpUrl : '';
  const str = (x: unknown): Record<string, string> => {
    const r: Record<string, string> = {};
    if (x && typeof x === 'object' && !Array.isArray(x)) for (const [k, v] of Object.entries(x)) if (typeof v === 'string' || typeof v === 'number') r[k] = String(v);
    return r;
  };
  if (url) {
    d.url = url.trim();
    d.headers = str(o.headers);
    if (!d.name) d.name = nameFromUrl(d.url);
    return d;
  }
  if (typeof o.command === 'string' && o.command.trim()) {
    d.transport = 'stdio';
    const parts = splitCommand(o.command.trim());
    d.command = parts[0] ?? '';
    d.args = [...parts.slice(1), ...(Array.isArray(o.args) ? o.args.filter((a): a is string => typeof a === 'string') : [])];
    d.env = str(o.env);
    return d;
  }
  return null;
}

function fromJson(text: string): PasteDraft | null {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    // Dán thiếu ngoặc ngoài cùng: `"notion": { "url": ... }`
    try {
      j = JSON.parse(`{${text.replace(/,\s*$/, '')}}`);
    } catch {
      return null;
    }
  }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const o = j as Record<string, unknown>;
  const box = (o.mcpServers ?? o.servers ?? (o.mcp && typeof o.mcp === 'object' ? (o.mcp as Record<string, unknown>).servers : undefined)) as unknown;
  if (box && typeof box === 'object' && !Array.isArray(box)) {
    for (const [name, v] of Object.entries(box as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        const d = fromServerObject(name, v as Record<string, unknown>);
        if (d) return d;
      }
    }
    return null;
  }
  const direct = fromServerObject(typeof o.name === 'string' ? o.name : '', o);
  if (direct) return direct;
  // { "notion": { "url": ... } }
  for (const [name, v] of Object.entries(o)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const d = fromServerObject(name, v as Record<string, unknown>);
      if (d) return d;
    }
  }
  return null;
}

/** `claude mcp add …`, `codex mcp add …`, `gemini mcp add …`. */
function fromMcpAdd(parts: string[]): PasteDraft | null {
  const i = parts.findIndex((p, idx) => p === 'add' && parts[idx - 1] === 'mcp');
  if (i < 0) return null;
  const d = emptyDraft();
  const rest = parts.slice(i + 1);
  const dash = rest.indexOf('--');
  const head = dash >= 0 ? rest.slice(0, dash) : rest;
  const tail = dash >= 0 ? rest.slice(dash + 1) : [];
  const pos: string[] = [];
  for (let k = 0; k < head.length; k++) {
    const p = head[k]!;
    if (p === '--header' || p === '-H') {
      const kv = parseHeaderLine(head[++k] ?? '');
      if (kv) d.headers[kv[0]] = kv[1];
    } else if (p === '--env' || p === '-e') {
      const e = head[++k] ?? '';
      const eq = e.indexOf('=');
      if (eq > 0) d.env[e.slice(0, eq)] = e.slice(eq + 1);
    } else if (p === '--url') {
      pos.push(head[++k] ?? '');
    } else if (p === '--transport' || p === '-t' || p === '--scope' || p === '-s' || p === '--bearer-token-env-var') {
      k++;
    } else if (!p.startsWith('-')) {
      pos.push(p);
    }
  }
  d.name = pos[0] ?? '';
  const url = pos.find((p) => isUrl(p));
  if (url) {
    d.url = url;
    if (!d.name || d.name === url) d.name = nameFromUrl(url);
    return d;
  }
  const cmd = tail.length ? tail : pos.slice(1);
  if (!cmd.length) return null;
  d.transport = 'stdio';
  d.command = cmd[0]!;
  d.args = cmd.slice(1);
  return d;
}

const RUNNERS = new Set(['npx', 'uvx', 'bunx', 'pnpm', 'node', 'python', 'python3', 'uv', 'docker', 'deno', 'bun']);

/** Tên gói từ lệnh: `npx -y @playwright/mcp@latest` → `playwright`. */
function nameFromCommand(command: string, args: string[]): string {
  const pkg = args.find((a) => !a.startsWith('-')) ?? command;
  const base = pkg.replace(/@[^/@]*$/, '').split('/').pop() ?? pkg;
  return base.replace(/^mcp-server-|^server-|-mcp-server$|-mcp$|^mcp-/g, '') || base;
}

/**
 * Nhận một cục văn bản chủ dán vào (link, khối JSON mcpServers, lệnh `claude mcp add`, `npx …`) và trả bản nháp form.
 * null = không nhận ra. Thuần, không đụng mạng.
 */
export function parsePaste(raw: string): PasteDraft | null {
  const text = (raw ?? '').trim();
  if (!text) return null;
  if (text.startsWith('{') || text.startsWith('"')) return fromJson(text);
  if (isUrl(text)) {
    const d = emptyDraft();
    d.url = text;
    d.name = nameFromUrl(text);
    return d;
  }
  const parts = splitCommand(text);
  if (!parts.length) return null;
  const viaAdd = fromMcpAdd(parts);
  if (viaAdd) return viaAdd;
  // Link kèm header trên các dòng sau: "https://… \n Authorization: Bearer xxx"
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (isUrl(lines[0] ?? '')) {
    const d = emptyDraft();
    d.url = lines[0]!;
    d.name = nameFromUrl(d.url);
    for (const l of lines.slice(1)) {
      const kv = parseHeaderLine(l);
      if (kv) d.headers[kv[0]] = kv[1];
    }
    return d;
  }
  // Biến môi trường đứng trước lệnh: `API_KEY=xxx npx -y pkg`
  const d = emptyDraft();
  let k = 0;
  while (k < parts.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(parts[k]!)) {
    const p = parts[k++]!;
    const eq = p.indexOf('=');
    d.env[p.slice(0, eq)] = p.slice(eq + 1);
  }
  const cmd = parts.slice(k);
  if (!cmd.length || !RUNNERS.has(cmd[0]!.replace(/^.*\//, ''))) return null;
  d.transport = 'stdio';
  d.command = cmd[0]!;
  d.args = cmd.slice(1);
  d.name = nameFromCommand(d.command, d.args);
  return d;
}

// ---------- Tên trong hub ----------

/** Tiền tố hub từ tên kết nối: "Notion (Công ty)" → "notion_cong_ty". Bỏ dấu tiếng Việt, tối đa 24 ký tự. */
export function slugifyConnection(name: string): string {
  const s = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24)
    .replace(/_+$/g, '');
  return s || 'ket_noi';
}

/** Tên tool bot thấy: `<slug>__<tool>`, chỉ [A-Za-z0-9_-], tối đa 64 ký tự (giới hạn của nhiều client MCP). */
export function hubToolName(slug: string, tool: string): string {
  const t = tool.replace(/[^A-Za-z0-9_-]/g, '_');
  return `${slug}__${t}`.slice(0, 64);
}
