// Gắn mỗi nhân vật (cast_characters) với một dự án Google Flow riêng + tên nhân vật đã đăng ký trong dự án đó.
import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  const run = (q: string) => sql.raw(q).execute(db);
  await run(`ALTER TABLE cast_characters ADD COLUMN IF NOT EXISTS flow_project_id text NOT NULL DEFAULT ''`);
  await run(`ALTER TABLE cast_characters ADD COLUMN IF NOT EXISTS flow_project_url text NOT NULL DEFAULT ''`);
  await run(`ALTER TABLE cast_characters ADD COLUMN IF NOT EXISTS flow_project_title text NOT NULL DEFAULT ''`);
  await run(`ALTER TABLE cast_characters ADD COLUMN IF NOT EXISTS flow_character_name text NOT NULL DEFAULT ''`);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const run = (q: string) => sql.raw(q).execute(db);
  await run(`ALTER TABLE cast_characters DROP COLUMN IF EXISTS flow_character_name`);
  await run(`ALTER TABLE cast_characters DROP COLUMN IF EXISTS flow_project_title`);
  await run(`ALTER TABLE cast_characters DROP COLUMN IF EXISTS flow_project_url`);
  await run(`ALTER TABLE cast_characters DROP COLUMN IF EXISTS flow_project_id`);
}
