import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>) {
  await sql`CREATE TABLE spa_sepay_config (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    enabled boolean NOT NULL, bank text NOT NULL, account text NOT NULL,
    prefix text NOT NULL, secret_enc text NOT NULL, updated_by text NOT NULL REFERENCES spa_staff(id),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`.execute(db);
  await sql`CREATE TABLE spa_sepay_qr (
    ref text PRIMARY KEY, order_id text NOT NULL REFERENCES spa_order(id),
    amount bigint NOT NULL CHECK (amount > 0), debt bigint NOT NULL,
    staff_id text NOT NULL REFERENCES spa_staff(id),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','paid','expired','review'))
  )`.execute(db);
  await sql`CREATE UNIQUE INDEX spa_sepay_pending ON spa_sepay_qr(order_id) WHERE state = 'pending'`.execute(db);
  await sql`CREATE TABLE spa_sepay_receipt (
    txn text PRIMARY KEY, ref text NOT NULL REFERENCES spa_sepay_qr(ref),
    amount bigint NOT NULL, matched boolean NOT NULL, received_at timestamptz NOT NULL DEFAULT now()
  )`.execute(db);
}
