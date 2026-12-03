// Hợp đồng giữa lớp mạng (mcp-client.ts, probe.ts, oauth.ts) và lớp ứng dụng (service.ts, hub.ts). Xem docs/KET-NOI.md.
import type { ConnectionPerm, ProbeResult, ToolAnnotations } from '@aios/shared';

/** Một máy chủ MCP cần gọi. `key` = khoá trong pool (id kết nối) để giữ phiên/tiến trình. */
export interface McpTarget {
  key: string;
  transport: 'http' | 'stdio';
  url?: string;
  /** Header đã dựng sẵn (key, Bearer OAuth…). */
  headers?: Record<string, string>;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
}

export interface RemoteTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema: Record<string, unknown>;
  annotations?: ToolAnnotations;
}

export interface ListToolsResult {
  /** serverInfo.title || serverInfo.name ('' nếu không có). */
  serverName: string;
  tools: RemoteTool[];
}

export interface CallToolResult {
  content: unknown[];
  structuredContent?: unknown;
  isError?: boolean;
}

/** Lỗi HTTP từ máy chủ MCP. status 401/403 + wwwAuthenticate để lớp trên biết cần đăng nhập lại. */
export class McpHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly wwwAuthenticate?: string,
  ) {
    super(message);
    this.name = 'McpHttpError';
  }
}

/** Lỗi không phải HTTP: hết giờ, tiến trình stdio chết, JSON-RPC trả error… */
export class McpError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
    this.name = 'McpError';
  }
}

export interface McpClientPool {
  listTools(t: McpTarget, opts?: { timeoutMs?: number }): Promise<ListToolsResult>;
  callTool(t: McpTarget, name: string, args: unknown, opts?: { timeoutMs?: number }): Promise<CallToolResult>;
  /** Bỏ phiên/tắt tiến trình của một kết nối (khi sửa, xoá, đổi token). */
  close(key: string): Promise<void>;
  closeAll(): Promise<void>;
}

export interface NetDeps {
  fetch?: typeof fetch;
  now?: () => number;
}

/** Thông tin OAuth của một kết nối. Lưu mã hoá trong connections.oauth_enc. */
export interface OAuthBlob {
  /** Máy chủ MCP (resource) và authorization server đã dò được. */
  resource: string;
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint?: string;
  clientId: string;
  clientSecret?: string;
  /** redirect_uri đã đăng ký với client này (DCR gắn client với redirect). */
  redirectUri: string;
  scope?: string;
  accessToken?: string;
  refreshToken?: string;
  /** epoch ms; undefined = không rõ hạn. */
  expiresAt?: number;
  tokenType?: string;
}

/** Trạng thái chờ giữa lúc mở trang đăng nhập và lúc callback về. Lớp ứng dụng giữ trong bộ nhớ theo `state`, 10 phút. */
export interface PendingAuth {
  state: string;
  codeVerifier: string;
  blob: OAuthBlob;
}

export interface BeginSignInInput {
  /** URL máy chủ MCP. */
  url: string;
  /** Địa chỉ callback đầy đủ, vd http://127.0.0.1:5273/api/connections/oauth/callback. */
  redirectUri: string;
  perm: ConnectionPerm;
  /** Blob cũ (đăng nhập lại): dùng lại client đã đăng ký nếu cùng redirectUri. */
  existing?: OAuthBlob | null;
  /** Mẫu khai scope cố định (bỏ trống = theo máy chủ). */
  scopes?: string[];
  /** Client tự tạo khi máy chủ không có DCR. */
  clientId?: string;
  clientSecret?: string;
}

export type ProbeFn = (url: string, key?: string, deps?: NetDeps) => Promise<ProbeResult>;
