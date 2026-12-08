-- Lenxy SMP — đăng nhập Google cho nhân viên qua Better Auth (apps/server/src/auth/better-auth.ts).
-- Bốn bảng ba_* là schema của Better Auth 1.7 (sinh bằng getMigrations, đổi tên qua modelName); đừng đổi tên cột,
-- Better Auth đọc/ghi theo đúng tên camelCase này. Ngày giờ Better Auth tự lưu dạng chuỗi ISO.
CREATE TABLE ba_user (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL,
  "image" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);

CREATE TABLE ba_session (
  "id" TEXT NOT NULL PRIMARY KEY,
  "expiresAt" DATE NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES ba_user ("id") ON DELETE CASCADE
);

CREATE TABLE ba_account (
  "id" TEXT NOT NULL PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES ba_user ("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" DATE,
  "refreshTokenExpiresAt" DATE,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);

CREATE TABLE ba_verification (
  "id" TEXT NOT NULL PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" DATE NOT NULL,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);

CREATE INDEX ba_session_userId_idx ON ba_session ("userId");
CREATE INDEX ba_account_userId_idx ON ba_account ("userId");
CREATE INDEX ba_verification_identifier_idx ON ba_verification ("identifier");

-- Nhân viên spa ↔ tài khoản Google. Ghi lần đầu khi email Google khớp spa_staff.email; từ đó tra theo liên kết,
-- nên đổi email trong hồ sơ không làm phiên nhảy sang người khác. Mỗi nhân viên một tài khoản và ngược lại.
-- Không dùng spa_staff.user_id: cột đó đang giữ 'passcode:<id>' và 'aios:owner'.
CREATE TABLE spa_staff_login (
  staff_id      TEXT NOT NULL PRIMARY KEY REFERENCES spa_staff(id) ON DELETE CASCADE,
  ba_user_id    TEXT NOT NULL UNIQUE REFERENCES ba_user("id") ON DELETE CASCADE,
  provider      TEXT NOT NULL DEFAULT 'google',
  email         TEXT NOT NULL,
  linked_at     TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);
