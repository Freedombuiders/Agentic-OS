// Lenxy SMP — test lát cắt thẻ liệu trình.
// Buổi trong thẻ là tiền khách đã trả: các test dưới đây canh đúng chỗ dễ mất tiền nhất —
// trừ buổi phải đủ chứng từ, không được vượt trần, huỷ buổi không được xoá dấu vết.
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../../../sqlite-legacy.js'; // test lớp spa SQLite cũ (sẽ bỏ cùng mã đó)
import { spaCardRoutes } from './routes.js';
import { legacyCardStore } from './store.js';
import { legacyIdempotency } from '../db/idempotency.js';
import type { SpaStores } from '../stores.js';

/** Chỉ các store lát cắt này cần (không kéo theo store của lát cắt khác). */
const legacyOnly = (d: Database.Database): SpaStores =>
  ({ backend: 'legacy', cards: legacyCardStore(d), idempotency: legacyIdempotency(d) }) as unknown as SpaStores;
import { issueCardsForOrder, spendPrepaid } from './repo.js';

/**
 * Các bảng của lát cắt khác (khách, dịch vụ, sản phẩm, đơn hàng) nằm ở migration 061–063.
 * Khi những file đó đã có thì CREATE TABLE IF NOT EXISTS dưới đây thành no-op;
 * khi chưa có, test vẫn chạy được với đúng cột mà 02-data-model.md mô tả.
 */
const STUB_SQL = `
CREATE TABLE IF NOT EXISTS spa_customer (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, full_name TEXT NOT NULL, phone TEXT NOT NULL,
  branch_id TEXT REFERENCES spa_branch(id), created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS spa_service (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, price INTEGER NOT NULL DEFAULT 0,
  sale_price INTEGER NOT NULL DEFAULT 0, duration_min INTEGER NOT NULL DEFAULT 60,
  status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE IF NOT EXISTS spa_product (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'ban',
  price INTEGER NOT NULL DEFAULT 0, base_unit TEXT NOT NULL DEFAULT 'cai', status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE IF NOT EXISTS spa_order (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, customer_id TEXT REFERENCES spa_customer(id),
  walkin_name TEXT, walkin_phone TEXT, branch_id TEXT REFERENCES spa_branch(id),
  kind TEXT NOT NULL DEFAULT 'ban' CHECK (kind IN ('ban','tru_buoi')),
  subtotal INTEGER NOT NULL DEFAULT 0, discount INTEGER NOT NULL DEFAULT 0,
  service_charge INTEGER NOT NULL DEFAULT 0, vat INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0, paid INTEGER NOT NULL DEFAULT 0, debt INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'cho_thanh_toan'
    CHECK (status IN ('nhap','cho_thanh_toan','ghi_no','da_thanh_toan','huy')),
  promo_code TEXT, room_bed TEXT, signature_url TEXT, note TEXT,
  created_by TEXT NOT NULL REFERENCES spa_staff(id), ordered_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), legacy_id TEXT
);
CREATE TABLE IF NOT EXISTS spa_order_line (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES spa_order(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('dich_vu','san_pham','goi_lieu_trinh','the_tra_truoc','tru_buoi')),
  service_id TEXT REFERENCES spa_service(id), product_id TEXT REFERENCES spa_product(id),
  package_id TEXT REFERENCES spa_package(id), card_item_id TEXT REFERENCES spa_card_item(id),
  name_snapshot TEXT NOT NULL, unit_price INTEGER NOT NULL DEFAULT 0, qty REAL NOT NULL DEFAULT 1,
  discount INTEGER NOT NULL DEFAULT 0, amount INTEGER NOT NULL DEFAULT 0,
  staff_id TEXT REFERENCES spa_staff(id), note TEXT
);
`;

const STAFF = 'st_ktv';
const STAFF2 = 'st_admin';
const CUSTOMER = 'cus_1';

let db: Database.Database;
let app: Hono;

/** Tạo gói liệu trình kèm các dịch vụ của nó. sessions = 0 cho gói unlimited. */
function seedPackage(name: string, services: Array<[string, number]>, opts: { unlimited?: boolean; price?: number; validityDays?: number | null } = {}): string {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO spa_package (id, code, name, face_value, discount, sale_price, validity_days, unlimited,
       session_gap_days, finish_within_days, status)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, 7, 90, 'active')`,
  ).run(id, `GOI-${name}`, name, opts.price ?? 10_000_000, opts.price ?? 10_000_000, opts.validityDays ?? null, opts.unlimited ? 1 : 0);
  for (const [serviceId, sessions] of services) {
    db.prepare('INSERT INTO spa_package_service (package_id, service_id, sessions, unit_price) VALUES (?, ?, ?, ?)').run(
      id, serviceId, opts.unlimited ? 0 : sessions, 1_000_000,
    );
  }
  return id;
}

/** Bán gói trong một đơn đã thanh toán rồi phát hành thẻ, trả về id thẻ. */
function sellAndIssue(packageId: string, amount = 10_000_000, orderedAt = new Date().toISOString()): string {
  const orderId = randomUUID();
  db.prepare(
    `INSERT INTO spa_order (id, code, customer_id, kind, subtotal, total, paid, debt, status, created_by, ordered_at)
     VALUES (?, ?, ?, 'ban', ?, ?, ?, 0, 'da_thanh_toan', ?, ?)`,
  ).run(orderId, `ĐH-T${Math.floor(Math.random() * 1e9)}`, CUSTOMER, amount, amount, amount, STAFF2, orderedAt);
  db.prepare(
    `INSERT INTO spa_order_line (id, order_id, kind, package_id, name_snapshot, unit_price, qty, amount)
     VALUES (?, ?, 'goi_lieu_trinh', ?, 'Gói liệu trình', ?, 1, ?)`,
  ).run(randomUUID(), orderId, packageId, amount, amount);
  const cards = issueCardsForOrder(db, orderId, STAFF2);
  expect(cards).toHaveLength(1);
  return cards[0]!.id;
}

async function call<T = any>(method: string, url: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await app.request(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-spa-actor': STAFF2 },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* không phải JSON */
  }
  return { status: res.status, data: data as T };
}

const itemsOf = (cardId: string) =>
  db.prepare('SELECT id, service_id, total, used FROM spa_card_item WHERE card_id = ? ORDER BY service_id').all(cardId) as Array<{
    id: string;
    service_id: string;
    total: number;
    used: number;
  }>;

/** Bất biến 9.3: card_item.used luôn bằng số card_usage chưa voided_at của item đó. */
function expectUsedMatchesUsages() {
  const bad = db
    .prepare(
      `SELECT i.id, i.used,
              (SELECT COUNT(*) FROM spa_card_usage u WHERE u.card_item_id = i.id AND u.voided_at IS NULL) AS live
         FROM spa_card_item i
        WHERE i.used <> (SELECT COUNT(*) FROM spa_card_usage u WHERE u.card_item_id = i.id AND u.voided_at IS NULL)`,
    )
    .all() as Array<{ id: string; used: number; live: number }>;
  expect(bad).toEqual([]);
}

// Test mount: spaActorMiddleware chỉ chạy ở routes.ts gốc, nên ở đây tự gắn actor.
// Header `x-spa-actor` KHÔNG được code thật tin nữa (header giả được) — nó chỉ còn ý nghĩa
// trong file test này, để mỗi request chọn được người thao tác. perms mở hết vì test
// kiểm nghiệp vụ, không kiểm phân quyền.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function withActor(inner: Hono<any>, defaultStaff: string): Hono {
  const outer = new Hono<{ Variables: { actor: unknown } }>();
  outer.use('*', async (c, next) => {
    const id = c.req.header('x-spa-actor') ?? defaultStaff;
    c.set('actor', { id, staffId: id, perms: { has: () => true } as unknown as Set<string> });
    await next();
  });
  outer.route('/', inner);
  return outer as unknown as Hono;
}

beforeEach(() => {
  db = openDb(':memory:');
  db.exec(STUB_SQL);
  db.prepare(
    `INSERT INTO spa_staff (id, code, full_name, phone, email, status, joined_at)
     VALUES (?, 'NV-00001', 'Kỹ Thuật Viên', '0900000001', 'ktv@lenxy.vn', 'active', '2026-01-01'),
            (?, 'NV-00003', 'Ninh Hồng Trúc Khanh', '0900000003', 'admin@lenxy.vn', 'active', '2026-01-01')`,
  ).run(STAFF, STAFF2);
  db.prepare('INSERT INTO spa_customer (id, code, full_name, phone, branch_id) VALUES (?, ?, ?, ?, ?)').run(
    CUSTOMER, 'KH-00001', 'Lê Võ Thuỷ Tiên', '0912345678', 'br_main',
  );
  db.prepare("INSERT INTO spa_service (id, code, name, price, duration_min) VALUES ('dv_1','DV-00001','Vi chạm nửa đầu',2000000,90)").run();
  db.prepare("INSERT INTO spa_service (id, code, name, price, duration_min) VALUES ('dv_2','DV-00002','Phục hồi nang tóc',1500000,60)").run();
  app = withActor(spaCardRoutes({ db: db as never, dataDir: os.tmpdir(), log: () => {} }, legacyOnly(db)), STAFF);
});

describe('phát hành thẻ', () => {
  it('mỗi dòng gói sinh một thẻ, mỗi dịch vụ trong gói sinh một dòng buổi', () => {
    const pkg = seedPackage('PH-12', [['dv_1', 5], ['dv_2', 3]], { price: 12_000_000, validityDays: 180 });
    const cardId = sellAndIssue(pkg, 12_000_000);
    const card = db.prepare('SELECT * FROM spa_card WHERE id = ?').get(cardId) as any;
    expect(card.code).toMatch(/^THE-LT-\d+$/);
    expect(card.value).toBe(12_000_000);
    expect(card.status).toBe('active');
    expect(card.expires_at).toBeTruthy();
    expect(itemsOf(cardId).map((i) => [i.service_id, i.total, i.used])).toEqual([
      ['dv_1', 5, 0],
      ['dv_2', 3, 0],
    ]);
  });

  it('gói unlimited phát hành thẻ với total = 0', () => {
    const pkg = seedPackage('Unlimited', [['dv_1', 0]], { unlimited: true, price: 50_000_000 });
    const cardId = sellAndIssue(pkg, 50_000_000);
    expect(itemsOf(cardId)[0]!.total).toBe(0);
  });

  it('gọi lại không phát hành thẻ trùng', () => {
    const pkg = seedPackage('PH-2', [['dv_1', 2]]);
    const cardId = sellAndIssue(pkg);
    const orderId = (db.prepare('SELECT order_id FROM spa_card WHERE id = ?').get(cardId) as any).order_id as string;
    expect(issueCardsForOrder(db, orderId, STAFF2)).toHaveLength(0);
    expect((db.prepare('SELECT COUNT(*) AS n FROM spa_card WHERE order_id = ?').get(orderId) as any).n).toBe(1);
  });
});

describe('trừ buổi', () => {
  it('một lần trừ buổi tạo đủ 3 bản ghi trong cùng một transaction', async () => {
    const pkg = seedPackage('PH-5', [['dv_1', 5]]);
    const cardId = sellAndIssue(pkg);
    const item = itemsOf(cardId)[0]!;

    const res = await call('POST', `/cards/${cardId}/use`, {
      items: [{ card_item_id: item.id, staff_id: STAFF, note: 'Buổi 1' }],
    });
    expect(res.status).toBe(200);
    expect(res.data.usages).toHaveLength(1);
    expect(res.data.usages[0].seq).toBe(1);

    // (1) đơn trừ buổi
    const order = db.prepare('SELECT * FROM spa_order WHERE id = ?').get(res.data.order_id) as any;
    expect(order.kind).toBe('tru_buoi');
    expect(order.total).toBe(0);
    expect(order.status).toBe('da_thanh_toan');
    expect(order.customer_id).toBe(CUSTOMER);

    // (2) dòng đơn trỏ đúng card_item và có KTV
    const lines = db.prepare('SELECT * FROM spa_order_line WHERE order_id = ?').all(res.data.order_id) as any[];
    expect(lines).toHaveLength(1);
    expect(lines[0].kind).toBe('tru_buoi');
    expect(lines[0].card_item_id).toBe(item.id);
    expect(lines[0].staff_id).toBe(STAFF);
    expect(lines[0].amount).toBe(0);

    // (3) bản ghi buổi + used tăng đúng 1
    const usages = db.prepare('SELECT * FROM spa_card_usage WHERE card_item_id = ?').all(item.id) as any[];
    expect(usages).toHaveLength(1);
    expect(usages[0].seq).toBe(1);
    expect(usages[0].order_id).toBe(res.data.order_id);
    expect(itemsOf(cardId)[0]!.used).toBe(1);
    expectUsedMatchesUsages();

    // thao tác chạm số buổi phải để lại dấu vết
    const log = db.prepare("SELECT COUNT(*) AS n FROM spa_audit_log WHERE entity = 'spa_card_usage' AND action = 'use'").get() as any;
    expect(log.n).toBe(1);
  });

  it('trừ nhiều buổi trong một lần gọi: seq chạy liên tiếp, chỉ một đơn', async () => {
    const pkg = seedPackage('PH-3', [['dv_1', 3]]);
    const cardId = sellAndIssue(pkg);
    const item = itemsOf(cardId)[0]!;
    const res = await call('POST', `/cards/${cardId}/use`, {
      items: [
        { card_item_id: item.id, staff_id: STAFF },
        { card_item_id: item.id, staff_id: STAFF },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.data.usages.map((u: any) => u.seq)).toEqual([1, 2]);
    expect(itemsOf(cardId)[0]!.used).toBe(2);
    expect((db.prepare('SELECT COUNT(*) AS n FROM spa_order_line WHERE order_id = ?').get(res.data.order_id) as any).n).toBe(2);
    expectUsedMatchesUsages();
  });

  it('không trừ vượt trần số buổi — trả 409 và KHÔNG ghi gì', async () => {
    const pkg = seedPackage('PH-1', [['dv_1', 1]]);
    const cardId = sellAndIssue(pkg);
    const item = itemsOf(cardId)[0]!;
    expect((await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] })).status).toBe(200);

    const ordersBefore = (db.prepare('SELECT COUNT(*) AS n FROM spa_order').get() as any).n;
    const over = await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] });
    expect(over.status).toBe(409);
    // thẻ đã 'done' sau buổi cuối nên thông báo nói thẻ khoá; quan trọng là không có bản ghi mới
    expect(itemsOf(cardId)[0]!.used).toBe(1);
    expect((db.prepare('SELECT COUNT(*) AS n FROM spa_order').get() as any).n).toBe(ordersBefore);
    expect((db.prepare('SELECT COUNT(*) AS n FROM spa_card_usage').get() as any).n).toBe(1);
    expectUsedMatchesUsages();
  });

  it('xin 3 buổi khi chỉ còn 2 thì hỏng cả lượt, không trừ nửa vời', async () => {
    const pkg = seedPackage('PH-2b', [['dv_1', 2]]);
    const cardId = sellAndIssue(pkg);
    const item = itemsOf(cardId)[0]!;
    const res = await call('POST', `/cards/${cardId}/use`, {
      items: [
        { card_item_id: item.id, staff_id: STAFF },
        { card_item_id: item.id, staff_id: STAFF },
        { card_item_id: item.id, staff_id: STAFF },
      ],
    });
    expect(res.status).toBe(409);
    expect(itemsOf(cardId)[0]!.used).toBe(0);
    expect((db.prepare('SELECT COUNT(*) AS n FROM spa_card_usage').get() as any).n).toBe(0);
  });

  it('dùng hết buổi thì thẻ chuyển done', async () => {
    const pkg = seedPackage('PH-1c', [['dv_1', 1], ['dv_2', 1]]);
    const cardId = sellAndIssue(pkg);
    const [a, b] = itemsOf(cardId);
    await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: a!.id, staff_id: STAFF }] });
    expect((db.prepare('SELECT status FROM spa_card WHERE id = ?').get(cardId) as any).status).toBe('active');
    const last = await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: b!.id, staff_id: STAFF }] });
    expect(last.data.card_status).toBe('done');
    expect((db.prepare('SELECT status FROM spa_card WHERE id = ?').get(cardId) as any).status).toBe('done');
  });

  it('thẻ unlimited trừ được không giới hạn và không bao giờ done', async () => {
    const pkg = seedPackage('Unlimited-2', [['dv_1', 0]], { unlimited: true, price: 50_000_000 });
    const cardId = sellAndIssue(pkg, 50_000_000);
    const item = itemsOf(cardId)[0]!;
    for (let i = 1; i <= 12; i++) {
      const res = await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] });
      expect(res.status).toBe(200);
      expect(res.data.usages[0].seq).toBe(i);
    }
    expect(itemsOf(cardId)[0]!.used).toBe(12);
    expect(itemsOf(cardId)[0]!.total).toBe(0);
    expect((db.prepare('SELECT status FROM spa_card WHERE id = ?').get(cardId) as any).status).toBe('active');
    expectUsedMatchesUsages();
  });

  it('thẻ hết hạn và thẻ đã thu hồi đều không trừ buổi được', async () => {
    const pkg = seedPackage('PH-exp', [['dv_1', 5]], { validityDays: 1 });
    const cardId = sellAndIssue(pkg, 10_000_000, '2026-01-01T09:00:00.000Z');
    const item = itemsOf(cardId)[0]!;
    const expired = await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] });
    expect(expired.status).toBe(409);
    expect((db.prepare('SELECT status FROM spa_card WHERE id = ?').get(cardId) as any).status).toBe('expired');

    const pkg2 = seedPackage('PH-rev', [['dv_1', 5]]);
    const card2 = sellAndIssue(pkg2);
    expect((await call('POST', `/cards/${card2}/revoke`, { reason: 'Khách khiếu nại' })).status).toBe(200);
    const item2 = itemsOf(card2)[0]!;
    expect((await call('POST', `/cards/${card2}/use`, { items: [{ card_item_id: item2.id, staff_id: STAFF }] })).status).toBe(409);
  });

  it('không trừ buổi của thẻ khác', async () => {
    const cardA = sellAndIssue(seedPackage('A', [['dv_1', 2]]));
    const cardB = sellAndIssue(seedPackage('B', [['dv_2', 2]]));
    const itemB = itemsOf(cardB)[0]!;
    expect((await call('POST', `/cards/${cardA}/use`, { items: [{ card_item_id: itemB.id, staff_id: STAFF }] })).status).toBe(404);
  });
});

describe('huỷ buổi đã trừ', () => {
  it('giảm used, giữ nguyên bản ghi và huỷ đơn trừ buổi', async () => {
    const pkg = seedPackage('PH-4', [['dv_1', 4]]);
    const cardId = sellAndIssue(pkg);
    const item = itemsOf(cardId)[0]!;
    const used = await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] });
    const usageId = used.data.usages[0].id as string;

    const before = (db.prepare('SELECT COUNT(*) AS n FROM spa_card_usage').get() as any).n;
    const res = await call('POST', `/cards/${cardId}/usages/${usageId}/void`, { reason: 'Trừ nhầm KTV' });
    expect(res.status).toBe(200);

    // KHÔNG xoá: số bản ghi giữ nguyên, chỉ thêm dấu huỷ
    expect((db.prepare('SELECT COUNT(*) AS n FROM spa_card_usage').get() as any).n).toBe(before);
    const row = db.prepare('SELECT * FROM spa_card_usage WHERE id = ?').get(usageId) as any;
    expect(row.voided_at).toBeTruthy();
    expect(row.voided_by).toBe(STAFF2);
    expect(row.void_reason).toBe('Trừ nhầm KTV');
    expect(itemsOf(cardId)[0]!.used).toBe(0);

    // đơn trừ buổi tương ứng bị huỷ, không xoá
    const order = db.prepare('SELECT * FROM spa_order WHERE id = ?').get(used.data.order_id) as any;
    expect(order.status).toBe('huy');
    // Bất biến 5: huỷ đơn phải để dấu vết, kể cả đơn trừ buổi 0đ.
    expect(order.cancelled_at).toBeTruthy();
    expect(order.cancel_reason).toContain('Trừ nhầm KTV');
    expectUsedMatchesUsages();
  });

  it('huỷ buổi của thẻ đã done thì thẻ sống lại thành active', async () => {
    const pkg = seedPackage('PH-1d', [['dv_1', 1]]);
    const cardId = sellAndIssue(pkg);
    const item = itemsOf(cardId)[0]!;
    const used = await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] });
    expect((db.prepare('SELECT status FROM spa_card WHERE id = ?').get(cardId) as any).status).toBe('done');
    await call('POST', `/cards/${cardId}/usages/${used.data.usages[0].id}/void`, { reason: 'Khách không tới' });
    expect((db.prepare('SELECT status FROM spa_card WHERE id = ?').get(cardId) as any).status).toBe('active');
    // trừ lại được; buổi mới mang seq 2 (MAX(seq) kể cả buổi đã huỷ + 1 — mục 6.4), không trùng số buổi đã huỷ
    const again = await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] });
    expect(again.status).toBe(200);
    expect(again.data.usages[0].seq).toBe(2);
    expectUsedMatchesUsages();
  });

  it('huỷ hai lần cùng một buổi là 409, huỷ không lý do là 400', async () => {
    const cardId = sellAndIssue(seedPackage('PH-2e', [['dv_1', 2]]));
    const item = itemsOf(cardId)[0]!;
    const used = await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] });
    const usageId = used.data.usages[0].id as string;
    expect((await call('POST', `/cards/${cardId}/usages/${usageId}/void`, { reason: 'Nhầm' })).status).toBe(200);
    expect((await call('POST', `/cards/${cardId}/usages/${usageId}/void`, { reason: 'Nhầm' })).status).toBe(409);
    const other = await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] });
    expect((await call('POST', `/cards/${cardId}/usages/${other.data.usages[0].id}/void`, { reason: '' })).status).toBe(400);
    expectUsedMatchesUsages();
  });
});

describe('bất biến 9.3 — used = số buổi chưa huỷ', () => {
  it('giữ đúng sau một chuỗi trừ và huỷ lẫn lộn', async () => {
    const cardId = sellAndIssue(seedPackage('PH-mix', [['dv_1', 6], ['dv_2', 6]]));
    const [a, b] = itemsOf(cardId);
    const r1 = await call('POST', `/cards/${cardId}/use`, {
      items: [
        { card_item_id: a!.id, staff_id: STAFF },
        { card_item_id: b!.id, staff_id: STAFF },
        { card_item_id: a!.id, staff_id: STAFF },
      ],
    });
    const r2 = await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: a!.id, staff_id: STAFF }] });
    expectUsedMatchesUsages();

    await call('POST', `/cards/${cardId}/usages/${r1.data.usages[0].id}/void`, { reason: 'Sai KTV' });
    expectUsedMatchesUsages();
    await call('POST', `/cards/${cardId}/usages/${r2.data.usages[0].id}/void`, { reason: 'Khách đổi lịch' });
    expectUsedMatchesUsages();

    const items = itemsOf(cardId);
    expect(items.find((i) => i.service_id === 'dv_1')!.used).toBe(1);
    expect(items.find((i) => i.service_id === 'dv_2')!.used).toBe(1);
    // đơn của lượt 1 còn một buổi sống nên KHÔNG bị huỷ
    expect((db.prepare('SELECT status FROM spa_order WHERE id = ?').get(r1.data.order_id) as any).status).toBe('da_thanh_toan');
    // đơn của lượt 2 chỉ có một buổi, buổi đó đã huỷ nên đơn phải huỷ theo
    expect((db.prepare('SELECT status FROM spa_order WHERE id = ?').get(r2.data.order_id) as any).status).toBe('huy');
  });
});

describe('tiền đã thu chưa trả dịch vụ', () => {
  it('quy đổi theo buổi còn lại và tách riêng thẻ unlimited', async () => {
    const cardId = sellAndIssue(seedPackage('PH-10', [['dv_1', 10]], { price: 10_000_000 }), 10_000_000);
    const item = itemsOf(cardId)[0]!;
    await call('POST', `/cards/${cardId}/use`, {
      items: Array.from({ length: 4 }, () => ({ card_item_id: item.id, staff_id: STAFF })),
    });
    sellAndIssue(seedPackage('UL', [['dv_2', 0]], { unlimited: true, price: 50_000_000 }), 50_000_000);

    const res = await call('GET', '/cards/unused-value');
    expect(res.status).toBe(200);
    // 10.000.000 × 6/10 = 6.000.000; thẻ unlimited KHÔNG góp 0 vào tổng
    expect(res.data.total).toBe(6_000_000);
    expect(res.data.card_count).toBe(1);
    expect(res.data.session_count).toBe(6);
    expect(res.data.unlimited.card_count).toBe(1);
    expect(res.data.unlimited.value).toBe(50_000_000);
    expect(res.data.unlimited.reason).toBeTruthy();
  });

  it('danh sách thẻ xếp theo rủi ro, thẻ unlimited trả remaining = null', async () => {
    sellAndIssue(seedPackage('Nho', [['dv_1', 2]], { price: 2_000_000 }), 2_000_000);
    const big = sellAndIssue(seedPackage('Lon', [['dv_2', 10]], { price: 40_000_000 }), 40_000_000);
    const res = await call('GET', '/cards?remaining=con');
    expect(res.status).toBe(200);
    expect(res.data.items[0].id).toBe(big);
    expect(res.data.unused_value_total).toBe(42_000_000);
    const ul = sellAndIssue(seedPackage('UL2', [['dv_1', 0]], { unlimited: true, price: 9_000_000 }), 9_000_000);
    const res2 = await call('GET', '/cards');
    const ulRow = res2.data.items.find((x: any) => x.id === ul);
    expect(ulRow.remaining_sessions).toBeNull();
    expect(ulRow.unused_value).toBeNull();
    expect(res2.data.unlimited_count).toBe(1);
  });
});

describe('chi tiết thẻ', () => {
  it('trả items, lịch sử buổi kèm giãn cách và khối nhịp buổi', async () => {
    const cardId = sellAndIssue(seedPackage('PH-rhythm', [['dv_1', 5]]), 10_000_000, '2026-01-01T02:00:00.000Z');
    const item = itemsOf(cardId)[0]!;
    await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }], used_at: '2026-01-08T02:00:00.000Z' });
    await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }], used_at: '2026-01-22T02:00:00.000Z' });

    const res = await call('GET', `/cards/${cardId}`);
    expect(res.status).toBe(200);
    expect(res.data.items).toHaveLength(1);
    expect(res.data.items[0].remaining).toBe(3);
    expect(res.data.usages.map((u: any) => u.gap_days)).toEqual([null, 14]);
    expect(res.data.rhythm.days_to_first).toBe(7);
    expect(res.data.rhythm.span_days).toBe(14);
    expect(res.data.rhythm.avg_gap_days).toBe(14);
    expect(res.data.rhythm.planned_gap_days).toBe(7);
  });

  it('thẻ không tồn tại trả 404', async () => {
    expect((await call('GET', '/cards/khong-co-that')).status).toBe(404);
  });
});

describe('gia hạn và thu hồi', () => {
  it('gia hạn thẻ hết hạn làm thẻ sống lại; thu hồi là một chiều', async () => {
    const cardId = sellAndIssue(seedPackage('PH-ext', [['dv_1', 3]], { validityDays: 1 }), 10_000_000, '2026-01-01T02:00:00.000Z');
    const item = itemsOf(cardId)[0]!;
    await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] }); // 409 → đánh dấu expired
    const ext = await call('POST', `/cards/${cardId}/extend`, { expires_at: '2099-12-31T00:00:00.000Z', reason: 'Khách đi công tác' });
    expect(ext.status).toBe(200);
    expect(ext.data.status).toBe('active');
    expect((await call('POST', `/cards/${cardId}/use`, { items: [{ card_item_id: item.id, staff_id: STAFF }] })).status).toBe(200);

    expect((await call('POST', `/cards/${cardId}/revoke`, { reason: 'Hoàn tiền cho khách' })).status).toBe(200);
    expect((await call('POST', `/cards/${cardId}/revoke`, { reason: 'Lần hai' })).status).toBe(409);
    expect((await call('POST', `/cards/${cardId}/extend`, { expires_at: null })).status).toBe(409);
  });
});

describe('ví trả trước', () => {
  it('mệnh giá MEMBER có sẵn, bán thẻ nạp đúng mệnh giá, tiêu quá số dư là 409; không còn endpoint tiêu ví riêng', async () => {
    const values = await call('GET', '/prepaid-values');
    expect(values.data.items.find((v: any) => v.name === 'MEMBER').face_value).toBe(5_000_000);

    const sold = await call('POST', '/prepaid-cards', { customer_id: CUSTOMER, value_id: 'ppv_member' });
    expect(sold.status).toBe(201);
    expect(sold.data.balance).toBe(5_000_000);

    // Mục 6.2: tiêu ví chỉ đi qua phiếu thu tk_tra_truoc của đơn (order/store.test.ts) — endpoint cũ đã bỏ.
    expect((await call('POST', `/prepaid-cards/${sold.data.id}/spend`, { amount: 2_000_000 })).status).toBe(404);

    // Hợp đồng của chính hàm trừ ví (lát đơn hàng gọi trong transaction thu tiền).
    expect(spendPrepaid(db, sold.data.id, 2_000_000, null, STAFF2).card.balance).toBe(3_000_000);
    expect(() => spendPrepaid(db, sold.data.id, 9_000_000, null, STAFF2)).toThrow(/chỉ còn 3000000đ/);
    expect((db.prepare('SELECT balance FROM spa_prepaid_card WHERE id = ?').get(sold.data.id) as any).balance).toBe(3_000_000);

    const txns = await call('GET', `/prepaid-cards/${sold.data.id}/txns`);
    expect(txns.data.items.map((t: any) => t.amount)).toEqual([5_000_000, -2_000_000]);
    expect(txns.data.items[1].balance_after).toBe(3_000_000);

    // tiêu hết thì ví chuyển used_up, số dư dừng ở 0 chứ không âm
    spendPrepaid(db, sold.data.id, 3_000_000, null, STAFF2);
    const card = db.prepare('SELECT * FROM spa_prepaid_card WHERE id = ?').get(sold.data.id) as any;
    expect(card.balance).toBe(0);
    expect(card.status).toBe('used_up');
  });
});

describe('gói liệu trình', () => {
  it('tạo gói kèm nhịp buổi và hạn hoàn thành, sửa được', async () => {
    const created = await call('POST', '/packages', {
      name: 'PH Phục Hồi Nang Tóc Yếu - 12 Buổi',
      face_value: 24_000_000,
      sale_price: 20_000_000,
      validity_days: 365,
      session_gap_days: 7,
      finish_within_days: 120,
      services: [{ service_id: 'dv_1', sessions: 12, unit_price: 2_000_000 }],
    });
    expect(created.status).toBe(201);
    expect(created.data.session_gap_days).toBe(7);
    expect(created.data.finish_within_days).toBe(120);
    expect(created.data.total_sessions).toBe(12);

    const patched = await call('PATCH', `/packages/${created.data.id}`, { sale_price: 18_000_000, session_gap_days: 10 });
    expect(patched.data.sale_price).toBe(18_000_000);
    expect(patched.data.session_gap_days).toBe(10);
    expect(patched.data.services).toHaveLength(1);
  });
});
