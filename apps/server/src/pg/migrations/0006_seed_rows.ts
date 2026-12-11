// Hàng mặc định mà migration SQLite cũ tự thêm (006_dream_studio.sql): kênh ẩn '_manual' chứa video dán link lẻ.
// Lệnh chép từ SQLite (import-sqlite.ts › SEED_ROWS) xoá hàng này trước khi chép bảng, vì SQLite cũ cũng có nó.
import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`INSERT INTO dream_channels (id, platform, handle, name, url, enabled, hidden)
    VALUES ('_manual', 'youtube', '_manual', 'Video dán tay', '', 0, 1) ON CONFLICT DO NOTHING`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DELETE FROM dream_channels WHERE id = '_manual'`.execute(db);
}
