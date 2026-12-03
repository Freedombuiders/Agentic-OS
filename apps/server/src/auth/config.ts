// Cấu hình đăng nhập, đọc từ biến môi trường (xem bảng trong README.md).

export interface AuthConfig {
  /** Origin công khai của AIOS (https://os.congty.vn); null = chưa đặt, chỉ dùng được trên máy này. */
  publicOrigin: string | null;
  /** Origin công khai của GenBot (https://bot.congty.vn); null = chưa đặt. */
  genbotPublicOrigin: string | null;
  /** Tin trình duyệt chạy thẳng trên máy này (localDirect) là chủ. Mặc định bật. */
  localTrust: boolean;
  /** Số ms được giữ phiên khi GenBot không trả lời, tính từ lần kiểm gần nhất thành công. */
  graceMs: number;
  /** Trang quản lý người dùng của GenBot, hiện trong menu người dùng. */
  genbotPeopleUrl: string;
}

const LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i;

/** Chỉ nhận https, hoặc http loopback; trả về origin (bỏ path/query). */
function parseOrigin(raw: string | undefined, allowLoopbackHttp: boolean): string | null {
  const v = (raw ?? '').trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    if (u.username || u.password) return null;
    if (u.protocol === 'https:') return u.origin;
    if (allowLoopbackHttp && u.protocol === 'http:' && LOOPBACK.test(u.hostname)) return u.origin;
  } catch {
    /* không hợp lệ */
  }
  return null;
}

export function readAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const hours = Number(env.AIOS_AUTH_GRACE_HOURS);
  return {
    publicOrigin: parseOrigin(env.AIOS_PUBLIC_URL, true),
    genbotPublicOrigin: parseOrigin(env.AIOS_GENBOT_PUBLIC_URL, false),
    localTrust: (env.AIOS_LOCAL_TRUST ?? '').trim() !== '0',
    graceMs: (Number.isFinite(hours) && hours > 0 ? hours : 12) * 3_600_000,
    genbotPeopleUrl: parseOrigin(env.AIOS_GENBOT_PEOPLE_URL, false) ? (env.AIOS_GENBOT_PEOPLE_URL ?? '').trim() : 'https://app.genbot.io/account',
  };
}
