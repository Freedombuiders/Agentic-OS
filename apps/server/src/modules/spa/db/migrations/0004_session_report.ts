// Postgres spa — báo cáo tình trạng da đầu theo buổi, tương ứng SQLite 077_spa_session_report.sql.
import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`CREATE TABLE spa_session_report (
    id          text PRIMARY KEY,
    card_id     text NOT NULL REFERENCES spa_card(id),
    customer_id text NOT NULL REFERENCES spa_customer(id),
    order_id    text NOT NULL UNIQUE REFERENCES spa_order(id),
    scan_code   text,
    scan_score  integer CHECK (scan_score BETWEEN 0 AND 100),
    scan_type   text,
    note        text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    created_by  text,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    updated_by  text
  )`.execute(db);
  await sql`CREATE INDEX spa_session_report_card_idx ON spa_session_report (card_id, created_at)`.execute(db);
  await sql`CREATE INDEX spa_session_report_cust_idx ON spa_session_report (customer_id, created_at)`.execute(db);

  await sql`CREATE TABLE spa_session_metric (
    report_id text NOT NULL REFERENCES spa_session_report(id) ON DELETE CASCADE,
    zone      text NOT NULL CHECK (zone IN ('tran','dinh','trai','phai')),
    metric    text NOT NULL CHECK (metric IN ('ba_nhon','nhay_cam','sac_to','rung_toc','lao_hoa')),
    score     integer NOT NULL CHECK (score BETWEEN 0 AND 100),
    PRIMARY KEY (report_id, zone, metric)
  )`.execute(db);

  await sql`CREATE TABLE spa_session_photo (
    id          text PRIMARY KEY,
    report_id   text NOT NULL REFERENCES spa_session_report(id) ON DELETE CASCADE,
    kind        text NOT NULL CHECK (kind IN ('thuc_te','soi')),
    zone        text CHECK (zone IN ('tran','dinh','trai','phai')),
    file        text NOT NULL UNIQUE,
    mime        text NOT NULL,
    size_bytes  bigint NOT NULL,
    width       integer,
    height      integer,
    sort        integer NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now(),
    created_by  text,
    CHECK (kind = 'thuc_te' OR zone IS NOT NULL)
  )`.execute(db);
  await sql`CREATE INDEX spa_session_photo_report_idx ON spa_session_photo (report_id, kind, zone, sort)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS spa_session_photo`.execute(db);
  await sql`DROP TABLE IF EXISTS spa_session_metric`.execute(db);
  await sql`DROP TABLE IF EXISTS spa_session_report`.execute(db);
}
