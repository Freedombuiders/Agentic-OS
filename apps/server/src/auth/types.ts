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
  /** 'google' = nhân viên spa đăng nhập Google (Better Auth); chỉ được vào /api/spa. */
  via?: 'google';
  /** Nhân viên spa ứng với phiên Google (spa_staff.id); resolveSpaActor dùng thẳng. */
  spaStaffId?: string;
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
  /** Thay đăng nhập Google (better-auth.ts) khi chạy test. */
  spaLogin?: import('./better-auth.js').SpaLogin;
  /** Spa chạy Postgres: bảng ba_* và tra nhân viên nằm trên Postgres (ctx.spaLogin). */
  spaLoginPg?: import('./better-auth.js').SpaLoginPg;
}
