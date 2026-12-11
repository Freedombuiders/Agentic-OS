import type { Context } from 'hono';

export type Role = 'admin' | 'member';

/** Người đang gọi API. owner = chủ máy (trình duyệt trên máy này hoặc owner của GenBot). */
export interface Principal {
  kind: 'owner' | 'person';
  role: Role;
  email: string | null;
  name: string | null;
  /** true = tin theo kết nối nội bộ (localDirect), không có phiên đăng nhập. */
  local: boolean;
  /** [BW] Khoá ổn định của người này để gắn dữ liệu riêng (AI Chat): 'owner', 'email:<email>', 'passcode:<id>'. */
  ref?: string;
}

/** [BW] Khoá người dùng cho dữ liệu riêng; thiếu principal (chạy không có auth, test) coi là chủ máy. */
export function principalRef(p: Principal | undefined): string {
  if (!p || p.kind === 'owner') return 'owner';
  if (p.ref) return p.ref;
  return p.email ? `email:${p.email.toLowerCase()}` : `name:${p.name ?? '?'}`;
}

/** Biến gắn vào ngữ cảnh Hono. */
export interface AuthVars {
  localDirect: boolean;
  principal: Principal;
}

/** Danh tính GenBot trả về (GB-SSO). */
export interface SsoIdentity {
  kind: 'owner' | 'person';
  email: string | null;
  name: string | null;
  role: Role;
}

/** Thứ có thể thay khi chạy test. */
export interface AuthDeps {
  env?: NodeJS.ProcessEnv;
  fetch?: typeof fetch;
  now?: () => number;
  /** Địa chỉ TCP của bên gọi. Mặc định lấy từ socket; test không có socket thì truyền vào đây. */
  peerAddress?: (c: Context) => string | undefined;
  /** Tìm GenBot trên máy này (luôn loopback http). */
  detectUi?: () => Promise<string | null>;
}
