// Kiểu bảng Postgres LÕI của AIOS (ngoài spa) cho Kysely. Viết tay, khớp migrations/*.ts trong thư mục này.
// Cùng CSDL với spa (SPA_DATABASE_URL); kiểu bảng spa nằm ở modules/spa/db/schema.gen.ts.
//
// Quy ước đổi kiểu từ SQLite: thời điểm đang lưu dạng ms → bigint (đọc ra number nhờ SPA_PG_PARSERS);
// cờ 0/1 → boolean (store đổi lại 0/1 cho DTO cũ); chuỗi ISO giữ text để không đổi định dạng trả về API.
import type { ColumnType, Generated } from 'kysely';

export interface SettingsTable {
  key: string;
  value: string;
}

export interface AuthSessionsTable {
  id: Generated<number>;
  token_hash: string;
  kind: string;
  email: string | null;
  name: string | null;
  role: string;
  sso_handle: string;
  created_at: number;
  last_seen_at: number;
  expires_at: number;
  checked_at: number;
  ip: string | null;
  user_agent: string | null;
  method: ColumnType<string, string | undefined, string>;
  passcode_id: number | null;
}

export interface AuthPendingTable {
  state: string;
  verifier: string;
  next: string;
  redirect_uri: string;
  genbot_base: string;
  created_at: number;
}

export interface AuthPasscodesTable {
  id: Generated<number>;
  name: string;
  role: string;
  code_hash: string;
  enabled: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: number;
  updated_at: number;
  last_used_at: number | null;
}

export interface AiosSqliteImportTable {
  tbl: string;
  rows: number;
  imported_at: Generated<string>;
}

export interface CoreDatabase {
  aios_sqlite_import: AiosSqliteImportTable;
  settings: SettingsTable;
  auth_sessions: AuthSessionsTable;
  auth_pending: AuthPendingTable;
  auth_passcodes: AuthPasscodesTable;
}
