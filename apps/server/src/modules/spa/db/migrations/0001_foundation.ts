// Postgres spa — nền + khách hàng. Tương ứng 060_spa_core.sql + 061_spa_customer.sql của SQLite,
// đổi kiểu theo docs/lenxy-smp/11-backend-postgres-s3.md mục 4:
//   tiền/đếm → bigint · cờ → boolean · thời điểm → timestamptz · ngày lịch → date · JSON → jsonb.
// Seed quyền (spa_permission) sẽ đi cùng migration RBAC ở bước 1.
import { sql, type Kysely } from 'kysely';

/**
 * Mỗi câu một phần tử: PGlite và giao thức extended của pg không nhận nhiều câu trong một lần gọi có tham số.
 */
const UP: string[] = [
  `CREATE TABLE spa_branch (
    id         text PRIMARY KEY,
    name       text NOT NULL,
    address    text,
    phone      text,
    active     boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE spa_staff (
    id           text PRIMARY KEY,
    code         text NOT NULL UNIQUE,
    user_id      text,
    full_name    text NOT NULL,
    nickname     text,
    phone        text NOT NULL,
    email        text NOT NULL,
    birthday     date,
    gender       text CHECK (gender IN ('nam','nu','khac')),
    id_number    text,
    id_issued_at date,
    id_issued_by text,
    address      text,
    province     text,
    branch_id    text REFERENCES spa_branch(id),
    hourly_rate  bigint CHECK (hourly_rate >= 0),
    shift_rate   bigint CHECK (shift_rate >= 0),
    can_login    boolean NOT NULL DEFAULT true,
    bookable     boolean NOT NULL DEFAULT true,
    status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
    joined_at    date NOT NULL,
    legacy_id    text,
    created_at   timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE spa_role (
    id     text PRIMARY KEY,
    name   text NOT NULL,
    kind   text NOT NULL CHECK (kind IN ('quan_tri','nhan_vien','khach_hang')),
    status text NOT NULL DEFAULT 'active',
    sort   integer NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE spa_permission (
    key       text PRIMARY KEY,
    group_key text NOT NULL,
    label     text NOT NULL,
    sensitive boolean NOT NULL DEFAULT false,
    sort      integer NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE spa_role_permission (
    role_id  text NOT NULL REFERENCES spa_role(id) ON DELETE CASCADE,
    perm_key text NOT NULL REFERENCES spa_permission(key) ON DELETE CASCADE,
    PRIMARY KEY (role_id, perm_key)
  )`,
  `CREATE TABLE spa_staff_role (
    staff_id text NOT NULL REFERENCES spa_staff(id) ON DELETE CASCADE,
    role_id  text NOT NULL REFERENCES spa_role(id) ON DELETE CASCADE,
    PRIMARY KEY (staff_id, role_id)
  )`,
  // Nhật ký bất biến. Quyền UPDATE/DELETE sẽ bị thu hồi khỏi role runtime (bước 4); không dùng trigger
  // để role migration vẫn sửa được khi cần đối soát.
  `CREATE TABLE spa_audit_log (
    id          text PRIMARY KEY,
    entity      text NOT NULL,
    entity_id   text NOT NULL,
    action      text NOT NULL,
    before_json jsonb,
    after_json  jsonb,
    actor_id    text NOT NULL,
    ip          text,
    created_at  timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX spa_audit_entity_idx ON spa_audit_log (entity, entity_id, created_at DESC)`,
  // Bộ đếm sinh mã. next = số sẽ cấp tiếp theo. Import đặt next = max(mã đã dùng) + 1.
  `CREATE TABLE spa_seq (
    name text PRIMARY KEY,
    next bigint NOT NULL CHECK (next >= 1)
  )`,
  `INSERT INTO spa_seq (name, next) VALUES
    ('customer', 1), ('order', 1), ('payment', 1), ('card', 1), ('prepaid_card', 1),
    ('service', 1), ('product', 1), ('staff', 1), ('package', 1),
    ('stock_doc_in', 1), ('stock_doc_out', 1), ('stock_doc_check', 1),
    ('cash_in', 1), ('cash_out', 1), ('appointment', 1)`,
  `INSERT INTO spa_branch (id, name) VALUES ('br_main', 'Tân Bình · HCM')`,
  `INSERT INTO spa_role (id, name, kind, sort) VALUES
    ('role_admin','Admin','quan_tri',1), ('role_manager','Quản lý','quan_tri',2),
    ('role_consultant','Tư vấn viên','nhan_vien',3), ('role_tech','KTV','nhan_vien',4),
    ('role_marketing','Marketing','nhan_vien',5), ('role_accountant','Kế toán','nhan_vien',6),
    ('role_cus_lead','KH tiềm năng','khach_hang',7), ('role_cus_return','Khách trở lại','khach_hang',8),
    ('role_cus_vip','Khách VIP','khach_hang',9)`,

  // ---- khách hàng (061) ----
  `CREATE TABLE spa_customer_group  (id text PRIMARY KEY, name text NOT NULL, sort integer NOT NULL DEFAULT 0)`,
  `CREATE TABLE spa_customer_source (id text PRIMARY KEY, name text NOT NULL, sort integer NOT NULL DEFAULT 0)`,
  `CREATE TABLE spa_customer (
    id               text PRIMARY KEY,
    code             text NOT NULL UNIQUE,
    code2            text,
    full_name        text NOT NULL CHECK (btrim(full_name) <> ''),
    phone            text NOT NULL,
    email            text,
    gender           text CHECK (gender IN ('nam','nu','khac')),
    birthday         date,
    job              text,
    facebook         text,
    nationality      text,
    id_number        text,
    tax_code         text,
    address          text,
    province         text,
    district         text,
    ward             text,
    branch_id        text REFERENCES spa_branch(id),
    group_id         text REFERENCES spa_customer_group(id),
    source_id        text REFERENCES spa_customer_source(id),
    referrer_code    text,
    owner_staff_id   text REFERENCES spa_staff(id),
    contact_staff_id text REFERENCES spa_staff(id),
    bank_holder      text,
    bank_name        text,
    bank_account     text,
    note             text,
    legacy_id        text,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    deleted_at       timestamptz
  )`,
  `CREATE UNIQUE INDEX spa_customer_phone_uq ON spa_customer (phone) WHERE deleted_at IS NULL`,
  `CREATE INDEX spa_customer_name_idx ON spa_customer (full_name)`,
  `CREATE INDEX spa_customer_group_idx ON spa_customer (group_id)`,
  `CREATE INDEX spa_customer_owner_idx ON spa_customer (owner_staff_id)`,
  `CREATE TABLE spa_tag (id text PRIMARY KEY, name text NOT NULL CHECK (btrim(name) <> ''))`,
  // Tên nhãn không phân biệt hoa thường — chặn ở DB để hai request cùng tạo một nhãn không sinh hai dòng.
  `CREATE UNIQUE INDEX spa_tag_name_uq ON spa_tag (lower(name))`,
  `CREATE TABLE spa_customer_tag (
    customer_id text NOT NULL REFERENCES spa_customer(id) ON DELETE CASCADE,
    tag_id      text NOT NULL REFERENCES spa_tag(id) ON DELETE CASCADE,
    PRIMARY KEY (customer_id, tag_id)
  )`,
  `CREATE INDEX spa_customer_tag_tag_idx ON spa_customer_tag (tag_id)`,
  `INSERT INTO spa_customer_group (id, name, sort) VALUES
    ('cg_lead','KH tiềm năng',1), ('cg_return','Khách trở lại',2), ('cg_vip','Khách VIP',3)`,
  `INSERT INTO spa_customer_source (id, name, sort) VALUES
    ('cs_facebook','Facebook',1), ('cs_zalo_oa','Zalo OA',2), ('cs_google','Google',3),
    ('cs_referral','Giới thiệu',4), ('cs_walkin','Walk-in',5)`,
];

const DOWN_TABLES = [
  'spa_customer_tag', 'spa_tag', 'spa_customer', 'spa_customer_source', 'spa_customer_group',
  'spa_seq', 'spa_audit_log', 'spa_staff_role', 'spa_role_permission', 'spa_permission', 'spa_role',
  'spa_staff', 'spa_branch',
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const stmt of UP) await sql.raw(stmt).execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const t of DOWN_TABLES) await sql.raw(`DROP TABLE IF EXISTS ${t}`).execute(db);
}
