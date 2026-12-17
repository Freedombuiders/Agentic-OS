import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>) {
  await sql`ALTER TABLE spa_sepay_config
    ADD COLUMN token_enc text,
    ADD COLUMN polling boolean NOT NULL DEFAULT false,
    ADD COLUMN lease text,
    ADD COLUMN lease_until timestamptz,
    ADD COLUMN scanned_at timestamptz,
    ADD COLUMN scan_error text`.execute(db);
  await sql`ALTER TABLE spa_sepay_receipt ADD COLUMN bank_ref text`.execute(db);
  await sql`CREATE UNIQUE INDEX spa_sepay_bank_ref ON spa_sepay_receipt(ref, bank_ref) WHERE bank_ref IS NOT NULL`.execute(db);
}
