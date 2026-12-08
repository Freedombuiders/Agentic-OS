// Đăng nhập Google cho nhân viên Lenxy SMP, qua Better Auth. Chạy SONG SONG với GB-SSO, passcode và chủ máy.
//
// Luật (fail-closed):
//   - Chỉ email Google đã xác minh, trùng spa_staff.email của một nhân viên đang hoạt động và can_login = 1.
//     Người lạ không tạo được tài khoản (hook user.create.before ném not_staff).
//   - Lần đầu khớp email thì ghi liên kết spa_staff_login (staff ↔ ba_user) + audit. Từ đó chỉ tra theo liên kết.
//   - Mỗi lần tạo phiên và mỗi request đều kiểm lại nhân viên: bị khoá hoặc tắt đăng nhập → không có phiên.
//   - Principal đến từ Google chỉ vào được /api/spa (luật ở auth/index.ts › guard).
// Nơi lưu: bảng ba_* nằm CÙNG CSDL với spa (docs/lenxy-smp/11-backend-postgres-s3.md mục 2).
//   - Mặc định: SQLite chung của AIOS (`db`), tra nhân viên bằng legacyTeamStore(db).
//   - Spa chạy Postgres: truyền `spa: { team: pgTeamStore(pg), baDialect: spaBaPostgresDialect(url) }`.
//     main.ts mở Postgres (modules/spa/db/runtime.ts) rồi gắn ctx.spaLogin → app.ts → createAuth → đây.
// Thiếu GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / BETTER_AUTH_SECRET thì tắt hẳn: route trả 404, nút Google ẩn.
import type Database from 'better-sqlite3';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { PostgresDialect, type Dialect } from 'kysely';
import pg from 'pg';
import { googleUsable, unlinkGoogle } from '../modules/spa/team/repo.js';
import { legacyTeamStore, type SpaTeamStore } from '../modules/spa/team/store.js';

export const BA_BASE_PATH = '/api/auth/ba';
/** Tiền tố cookie của Better Auth, để khỏi lẫn với cookie của app khác cùng localhost. */
export const BA_COOKIE_PREFIX = 'aios_ba';
const SESSION_TTL_S = 30 * 24 * 3600;
const SECRET_MIN = 32;

export interface BaConfig {
  enabled: boolean;
  /** Vì sao đang tắt (để log khi khởi động). */
  reason: string | null;
  clientId: string;
  clientSecret: string;
  secret: string;
  /** Origin trình duyệt mở AIOS; redirect URI của Google = baseURL + /api/auth/ba/callback/google. */
  baseURL: string;
}

const LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i;

function originOf(raw: string | undefined): string | null {
  const v = (raw ?? '').trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    if (u.username || u.password) return null;
    if (u.protocol === 'https:' || (u.protocol === 'http:' && LOOPBACK.test(u.hostname))) return u.origin;
  } catch {
    /* không hợp lệ */
  }
  return null;
}

export function readBaConfig(env: NodeJS.ProcessEnv, publicOrigin: string | null): BaConfig {
  const clientId = env.GOOGLE_CLIENT_ID?.trim() ?? '';
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim() ?? '';
  const secret = env.BETTER_AUTH_SECRET?.trim() ?? '';
  // Mặc định: AIOS_PUBLIC_URL nếu có, không thì trang web dev (Vite :5273 proxy /api sang :4480).
  const baseURL = originOf(env.BETTER_AUTH_URL) ?? publicOrigin ?? 'http://localhost:5273';
  let reason: string | null = null;
  if (!clientId || !clientSecret) reason = 'Chưa đặt GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET trong .env.';
  else if (secret.length < SECRET_MIN) reason = `BETTER_AUTH_SECRET phải dài ít nhất ${SECRET_MIN} ký tự.`;
  return { enabled: reason === null, reason, clientId, clientSecret, secret, baseURL };
}

// ---------- Tra nhân viên (qua store đội ngũ: SQLite cũ hoặc Postgres) ----------

const deny = (code: 'not_staff' | 'email_unverified' | 'staff_blocked', message: string) => new APIError('FORBIDDEN', { code, message });

/** Hook user.create.before: chặn người lạ trước khi có hàng ba_user. */
export async function gateNewUser(team: SpaTeamStore, user: { email?: string | null; emailVerified?: boolean | null }): Promise<void> {
  if (!user.email) throw deny('not_staff', 'Tài khoản Google không có email.');
  if (!user.emailVerified) throw deny('email_unverified', 'Email Google chưa được xác minh.');
  if (!(await team.googleEligibleStaff(user.email))) throw deny('not_staff', 'Email này không thuộc nhân viên nào được phép đăng nhập.');
}

/**
 * Hook session.create.before: lấy (hoặc lần đầu ghi) liên kết nhân viên rồi kiểm nhân viên còn được đăng nhập.
 * Trả staffId; không được thì ném APIError (Better Auth chuyển về /login?error=<code>).
 */
export async function gateNewSession(team: SpaTeamStore, baUserId: string, ip?: string | null): Promise<string> {
  const r = await team.gateGoogleSession(baUserId, ip ?? null);
  if (!r.ok) throw deny(r.code, r.message);
  return r.staffId;
}

/** Huỷ liên kết Google của một nhân viên (SQLite cũ). Route dùng `stores.team.unlinkGoogle`. */
export function unlinkStaff(db: Database.Database, staffId: string, actorId: string, ip?: string): boolean {
  return unlinkGoogle(db, staffId, actorId, ip);
}

// ---------- Instance ----------

export interface GoogleStaff {
  staffId: string;
  baUserId: string;
  email: string;
  name: string | null;
}

export interface SpaLogin {
  config: BaConfig;
  enabled: boolean;
  /** Xử lý mọi request dưới /api/auth/ba/*. */
  handler: (req: Request) => Promise<Response>;
  /** Phiên Google hợp lệ của nhân viên còn được đăng nhập; không có thì null (không bao giờ ném). */
  sessionStaff: (headers: Headers) => Promise<GoogleStaff | null>;
  /** Đăng xuất phiên Better Auth; trả các Set-Cookie cần gửi về (rỗng nếu không có phiên). */
  signOut: (headers: Headers) => Promise<string[]>;
}

/** Nơi Better Auth và hook liên kết nhân viên đọc/ghi khi spa chạy Postgres. */
export interface SpaLoginPg {
  /** Store đội ngũ trên Postgres (tra/ghi spa_staff_login, audit). */
  team: SpaTeamStore;
  /**
   * Dialect Kysely cho Better Auth trên CÙNG CSDL Postgres. Phải dùng parser MẶC ĐỊNH của driver (timestamptz → Date):
   * pool của spa (createSpaPg) đổi timestamptz thành chuỗi, Better Auth sẽ so hạn phiên sai.
   */
  baDialect: Dialect;
}

/** Dialect Postgres cho Better Auth: pool riêng, parser mặc định của `pg`. */
export function spaBaPostgresDialect(url: string, opts: { max?: number; searchPath?: string } = {}): Dialect {
  const pool = new pg.Pool({
    connectionString: url,
    max: opts.max ?? 4,
    ...(opts.searchPath ? { options: `-c search_path=${opts.searchPath}` } : {}),
  });
  // Như createSpaPg: kết nối rảnh bị cắt không được làm sập server.
  pool.on('error', (err) => console.error(`[spa] kết nối Postgres (đăng nhập Google) bị lỗi: ${err.message}`));
  return new PostgresDialect({ pool });
}

export function createSpaLogin(
  db: Database.Database,
  opts: { env: NodeJS.ProcessEnv; publicOrigin: string | null; spa?: SpaLoginPg },
): SpaLogin {
  const config = readBaConfig(opts.env, opts.publicOrigin);
  const team = opts.spa?.team ?? legacyTeamStore(db);
  if (!config.enabled) {
    return {
      config,
      enabled: false,
      handler: async () => Response.json({ error: 'Đăng nhập Google đang tắt.', code: 'google_disabled' }, { status: 404 }),
      sessionStaff: async () => null,
      signOut: async () => [],
    };
  }

  const trusted = new Set<string>([config.baseURL, 'http://localhost:5273', 'http://localhost:4480']);
  if (opts.publicOrigin) trusted.add(opts.publicOrigin);

  const ba = betterAuth({
    appName: 'Lenxy SMP',
    database: opts.spa ? { dialect: opts.spa.baDialect, type: 'postgres' } : db,
    secret: config.secret,
    baseURL: config.baseURL,
    basePath: BA_BASE_PATH,
    trustedOrigins: [...trusted],
    // Chỉ Google; không có đăng ký bằng email/mật khẩu.
    emailAndPassword: { enabled: false },
    socialProviders: {
      google: { clientId: config.clientId, clientSecret: config.clientSecret, prompt: 'select_account' },
    },
    user: { modelName: 'ba_user' },
    session: { modelName: 'ba_session', expiresIn: SESSION_TTL_S },
    account: { modelName: 'ba_account', accountLinking: { enabled: false } },
    verification: { modelName: 'ba_verification' },
    advanced: { cookiePrefix: BA_COOKIE_PREFIX },
    // Lỗi đăng nhập quay về trang /login của AIOS kèm ?error=<code>.
    onAPIError: { errorURL: '/login' },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            await gateNewUser(team, user);
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            await gateNewSession(team, session.userId, session.ipAddress ?? null);
          },
        },
      },
    },
  });

  const hasCookie = (headers: Headers) => (headers.get('cookie') ?? '').includes(BA_COOKIE_PREFIX);

  return {
    config,
    enabled: true,
    handler: (req) => ba.handler(req),
    sessionStaff: async (headers) => {
      if (!hasCookie(headers)) return null;
      try {
        const s = await ba.api.getSession({ headers });
        if (!s) return null;
        const staff = await team.googleLinkedStaff(s.user.id);
        if (!googleUsable(staff)) return null;
        return { staffId: staff.id, baUserId: s.user.id, email: s.user.email, name: s.user.name || null };
      } catch {
        return null;
      }
    },
    signOut: async (headers) => {
      if (!hasCookie(headers)) return [];
      try {
        const res = await ba.api.signOut({ headers, asResponse: true });
        return res.headers.getSetCookie();
      } catch {
        return [];
      }
    },
  };
}
