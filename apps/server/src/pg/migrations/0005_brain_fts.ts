// Tìm kiếm Kho kiến thức trên Postgres (thay FTS5 của SQLite):
//   aios_fold(text): bỏ dấu + chữ thường, cùng bảng đổi với brain/fold.ts (JS) để câu truy vấn và chỉ mục khớp nhau.
//   brain_docs.fts: tsvector sinh sẵn (tiêu đề trọng số A, nội dung B), có chỉ mục GIN.
import { sql, type Kysely } from 'kysely';
import { FOLD_FROM, FOLD_TO } from '../../brain/fold.js';

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql.raw(`CREATE FUNCTION aios_fold(t text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT translate(t, ${lit(FOLD_FROM)}, ${lit(FOLD_TO)})
  $$`).execute(db);
  await sql.raw(`ALTER TABLE brain_docs ADD COLUMN fts tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple'::regconfig, aios_fold(title)), 'A') || setweight(to_tsvector('simple'::regconfig, aios_fold(content)), 'B')
  ) STORED`).execute(db);
  await sql.raw('CREATE INDEX brain_docs_fts_idx ON brain_docs USING gin (fts)').execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql.raw('ALTER TABLE brain_docs DROP COLUMN fts').execute(db);
  await sql.raw('DROP FUNCTION aios_fold(text)').execute(db);
}
