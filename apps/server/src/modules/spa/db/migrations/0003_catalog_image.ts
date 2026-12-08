// Postgres spa — ảnh minh hoạ sản phẩm & dịch vụ, tương ứng SQLite 076_spa_catalog_image.sql.
import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`CREATE TABLE spa_catalog_image (
    id          text PRIMARY KEY,
    owner_kind  text NOT NULL CHECK (owner_kind IN ('product','service')),
    owner_id    text NOT NULL,
    file        text NOT NULL UNIQUE,
    mime        text NOT NULL,
    size_bytes  bigint NOT NULL,
    width       integer,
    height      integer,
    sort        integer NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now(),
    created_by  text
  )`.execute(db);
  await sql`CREATE INDEX spa_catalog_image_owner_idx ON spa_catalog_image (owner_kind, owner_id, sort)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS spa_catalog_image`.execute(db);
}
