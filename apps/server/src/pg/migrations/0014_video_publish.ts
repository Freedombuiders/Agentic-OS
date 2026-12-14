// Kho video × đăng bài: lần đăng qua brand_publish nhớ video của Kho video; kênh Kho video nhớ kênh Marketing tương ứng.
import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql.raw(`ALTER TABLE publish_requests ADD COLUMN IF NOT EXISTS video_id text`).execute(db);
  await sql.raw(`ALTER TABLE vl_channels ADD COLUMN IF NOT EXISTS mkt_channel_id text`).execute(db);
  await sql.raw(`CREATE UNIQUE INDEX IF NOT EXISTS vl_channels_mkt ON vl_channels (mkt_channel_id) WHERE mkt_channel_id IS NOT NULL`).execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  void db;
}
