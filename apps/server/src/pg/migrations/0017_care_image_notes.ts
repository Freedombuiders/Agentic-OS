// Phần AIOS đọc được từ ảnh khách gửi (bill chuyển khoản, ảnh sản phẩm…): mỗi tin ảnh một hàng, đọc một lần rồi dùng lại
// cho bot GenBot (API chỉ nhận chữ) và agent ngoài. text rỗng + error = đọc lỗi, không đọc lại liên tục.
import { sql, type Kysely } from 'kysely';

const NOW = "to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"')";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql.raw(`CREATE TABLE IF NOT EXISTS care_image_notes (
    message_id bigint PRIMARY KEY,
    text text NOT NULL DEFAULT '',
    model text NOT NULL DEFAULT '',
    error text,
    created_at text NOT NULL DEFAULT ${NOW},
    rowid bigint GENERATED ALWAYS AS (message_id) STORED
  )`).execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql.raw('DROP TABLE IF EXISTS care_image_notes').execute(db);
}
