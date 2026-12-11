// Lenxy SMP — kiểm bất biến tồn kho (docs/lenxy-smp/04-business-rules.md mục 6 và 9.4).
// Chạy trên DB trong bộ nhớ, đi qua đúng các route thật nên bắt được cả lỗi ở tầng HTTP.
import os from 'node:os';
import type Database from 'better-sqlite3';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SpaStockDoc, SpaStockList, SpaStockMove } from '@aios/shared';
import { openDb } from '../../../sqlite-legacy.js'; // test lớp spa SQLite cũ (sẽ bỏ cùng mã đó)
import { checkStockInvariant, consumeForService } from './repo.js';
import { spaStockRoutes } from './routes.js';
import { legacyStockStore } from './store.js';
import { legacyIdempotency } from '../db/idempotency.js';
import type { SpaStores } from '../stores.js';

/** Chỉ các store lát cắt này cần (không kéo theo store của lát cắt khác). */
import { legacyImageStore } from '../catalog/images-store.js';
const legacyOnly = (d: Database.Database): SpaStores =>
  ({ backend: 'legacy', stock: legacyStockStore(d), images: legacyImageStore(d), idempotency: legacyIdempotency(d) }) as unknown as SpaStores;

const WH = 'wh_main';
const P_CHAI = 'p_dau_goi'; // base: chai, sub: ml, 1 chai = 100 ml
const P_HOP = 'p_serum'; // chỉ có đơn vị gốc
const STAFF = 'nv_test';

let db: Database.Database;
let app: Hono;

/**
 * Lát cắt catalog (062) có thể chưa chạy khi test này chạy một mình, nên dựng bảng
 * spa_product tối thiểu theo đúng docs/lenxy-smp/02-data-model.md mục 2.2.
 * Khi 062 đã có thì CREATE TABLE IF NOT EXISTS không làm gì cả.
 */
function seed(): void {
  db.exec(`CREATE TABLE IF NOT EXISTS spa_product (
    id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, sku TEXT, barcode TEXT, name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('ban','tieu_hao','thuoc')), brand_id TEXT, category_id TEXT,
    cost_price INTEGER, price INTEGER NOT NULL, sale_price INTEGER NOT NULL DEFAULT 0,
    base_unit TEXT NOT NULL, sub_unit TEXT, sub_ratio REAL,
    status TEXT NOT NULL DEFAULT 'active', legacy_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  const p = db.prepare(
    `INSERT OR IGNORE INTO spa_product (id, code, name, kind, price, cost_price, base_unit, sub_unit, sub_ratio)
     VALUES (?, ?, ?, 'ban', ?, ?, ?, ?, ?)`,
  );
  p.run(P_CHAI, 'SP-00001', 'Dầu gội detox Gyerimdang', 350_000, 200_000, 'chai', 'ml', 100);
  p.run(P_HOP, 'SP-00002', 'Serum dưỡng tóc', 500_000, null, 'hop', null, null);
  db.prepare(
    `INSERT OR IGNORE INTO spa_staff (id, code, full_name, phone, email, joined_at)
     VALUES (?, 'NV-00001', 'Nguyễn Thị Kho', '0900000001', 'kho@lenxy.vn', '2024-01-01')`,
  ).run(STAFF);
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
  seed();
  app = withActor(spaStockRoutes({ db: db as never, dataDir: os.tmpdir(), log: () => {} }, legacyOnly(db)), STAFF);
});

async function call<T = unknown>(method: string, url: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await app.request(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* lỗi không phải JSON */
  }
  return { status: res.status, data: data as T };
}

const makeDoc = (over: Record<string, unknown> = {}) =>
  call<SpaStockDoc>('POST', '/stock/docs', {
    kind: 'nhap',
    warehouse_id: WH,
    partner: 'NCC Gyerimdang',
    lines: [{ product_id: P_CHAI, qty: 10, unit: 'chai', unit_cost: 200_000 }],
    ...over,
  });

const qtyOf = (productId: string): number =>
  Number((db.prepare('SELECT qty FROM spa_stock WHERE warehouse_id = ? AND product_id = ?').get(WH, productId) as { qty: number } | undefined)?.qty ?? 0);

const moveCount = (): number => Number((db.prepare('SELECT COUNT(*) AS n FROM spa_stock_move').get() as { n: number }).n);

describe('bất biến qty = opening_qty + Σ move.qty', () => {
  it('đúng sau khi nhập, xuất và kiểm kê', async () => {
    db.prepare('INSERT INTO spa_stock (warehouse_id, product_id, opening_qty, qty) VALUES (?, ?, 4, 4)').run(WH, P_HOP);

    const nhap = (await makeDoc({ post: true })).data;
    expect(nhap.status).toBe('posted');
    const xuat = (await makeDoc({ kind: 'xuat', post: true, lines: [{ product_id: P_CHAI, qty: 3, unit: 'chai' }] })).data;
    expect(xuat.status).toBe('posted');
    // Kiểm kê: dòng phiếu ghi số ĐẾM ĐƯỢC, hệ thống tự sinh move chênh lệch.
    await makeDoc({ kind: 'kiem_ke', post: true, lines: [{ product_id: P_HOP, qty: 6, unit: 'hop' }] });

    expect(qtyOf(P_CHAI)).toBe(7); // 0 + 10 − 3
    expect(qtyOf(P_HOP)).toBe(6); // 4 (đầu kỳ) + 2 (chênh kiểm kê)
    expect(checkStockInvariant(db)).toEqual([]);

    // Cộng tay lại từ sổ cái để chắc chắn qty không được ghi từ nguồn nào khác.
    for (const pid of [P_CHAI, P_HOP]) {
      const row = db
        .prepare(
          `SELECT s.opening_qty + COALESCE((SELECT SUM(m.qty) FROM spa_stock_move m
             WHERE m.warehouse_id = s.warehouse_id AND m.product_id = s.product_id), 0) AS expected
             FROM spa_stock s WHERE s.warehouse_id = ? AND s.product_id = ?`,
        )
        .get(WH, pid) as { expected: number };
      expect(qtyOf(pid)).toBeCloseTo(row.expected, 9);
    }
  });
});

describe('phiếu nháp', () => {
  it('không sinh move và không đổi tồn, ghi sổ xong mới đổi', async () => {
    const draft = (await makeDoc()).data;
    expect(draft.status).toBe('draft');
    expect(moveCount()).toBe(0);
    expect(qtyOf(P_CHAI)).toBe(0);

    const posted = (await call<SpaStockDoc>('POST', `/stock/docs/${draft.id}/post`)).data;
    expect(posted.status).toBe('posted');
    expect(posted.posted_at).not.toBeNull();
    expect(moveCount()).toBe(1);
    expect(qtyOf(P_CHAI)).toBe(10);

    // Ghi sổ lần hai bị chặn để không nhân đôi tồn.
    expect((await call('POST', `/stock/docs/${draft.id}/post`)).status).toBe(409);
    expect(qtyOf(P_CHAI)).toBe(10);
  });
});

describe('huỷ phiếu', () => {
  it('phiếu đã ghi sổ: sinh move đảo dấu, tồn về như cũ, move cũ còn nguyên', async () => {
    const doc = (await makeDoc({ post: true })).data;
    expect(qtyOf(P_CHAI)).toBe(10);

    const voided = (await call<SpaStockDoc>('POST', `/stock/docs/${doc.id}/void`, { reason: 'Nhập nhầm nhà cung cấp' })).data;
    expect(voided.status).toBe('void');
    expect(qtyOf(P_CHAI)).toBe(0);

    const moves = (await call<{ items: SpaStockMove[] }>('GET', `/stock/moves?product_id=${P_CHAI}`)).data.items;
    expect(moves).toHaveLength(2); // move gốc KHÔNG bị xoá
    expect(moves.map((m) => m.qty).sort((a, b) => a - b)).toEqual([-10, 10]);
    expect(checkStockInvariant(db)).toEqual([]);

    expect((await call('POST', `/stock/docs/${doc.id}/void`, {})).status).toBe(409);
  });

  it('phiếu nháp: chỉ đổi trạng thái, không đụng sổ cái', async () => {
    const doc = (await makeDoc()).data;
    const voided = (await call<SpaStockDoc>('POST', `/stock/docs/${doc.id}/void`, {})).data;
    expect(voided.status).toBe('void');
    expect(moveCount()).toBe(0);
    expect((await call('POST', `/stock/docs/${doc.id}/post`)).status).toBe(409);
  });
});

describe('quy đổi đơn vị', () => {
  it('qty_base = qty_sub / sub_ratio khi nhập theo đơn vị phụ', async () => {
    // 800 ml với 1 chai = 100 ml → 8 chai.
    const doc = (await makeDoc({ post: true, lines: [{ product_id: P_CHAI, qty: 800, unit: 'ml', unit_cost: 2000 }] })).data;
    expect(doc.lines[0]!.qty).toBe(800);
    expect(doc.lines[0]!.qty_base).toBe(8);
    expect(qtyOf(P_CHAI)).toBe(8);

    const move = db.prepare('SELECT qty, unit FROM spa_stock_move WHERE product_id = ?').get(P_CHAI) as { qty: number; unit: string };
    expect(move.qty).toBe(8);
    expect(move.unit).toBe('chai'); // sổ cái luôn ghi theo đơn vị gốc

    // Xuất theo đơn vị gốc rồi đối chiếu cả hai cách đọc trên màn kho.
    await makeDoc({ kind: 'xuat', post: true, lines: [{ product_id: P_CHAI, qty: 1, unit: 'chai' }] });
    const row = (await call<SpaStockList>('GET', '/stock')).data.items.find((i) => i.product_id === P_CHAI)!;
    expect(row.qty).toBe(7);
    expect(row.qty_sub).toBe(700);
    expect(checkStockInvariant(db)).toEqual([]);
  });
});

describe('tồn âm', () => {
  it('cho phép xuất quá tồn nhưng đánh dấu và đếm được', async () => {
    await makeDoc({ kind: 'xuat', post: true, lines: [{ product_id: P_CHAI, qty: 5, unit: 'chai' }] });
    const list = (await call<SpaStockList>('GET', '/stock')).data;
    const row = list.items.find((i) => i.product_id === P_CHAI)!;
    expect(row.qty).toBe(-5);
    expect(row.state).toBe('am');
    expect(list.summary.negative_count).toBe(1);
    expect(list.summary.negative_qty).toBe(-5);

    const onlyNeg = (await call<SpaStockList>('GET', '/stock?negative_only=1')).data;
    expect(onlyNeg.items.every((i) => i.qty < 0)).toBe(true);
    expect(onlyNeg.items).toHaveLength(1);
  });

  it('thiếu giá nhập thì giá trị tồn là null kèm lý do, không phải 0', async () => {
    await makeDoc({ post: true, lines: [{ product_id: P_HOP, qty: 2, unit: 'hop' }] }); // không gửi unit_cost
    const summary = (await call<SpaStockList>('GET', '/stock')).data.summary;
    expect(summary.value).toBeNull();
    expect(summary.missing_cost_count).toBe(1);
    expect(summary.value_note).toContain('Chưa tính được');
  });
});

describe('xác thực đầu vào', () => {
  it('chặn phiếu rỗng, kho lạ và phiếu không tồn tại', async () => {
    expect((await makeDoc({ lines: [] })).status).toBe(400);
    expect((await makeDoc({ warehouse_id: 'wh_khong_co' })).status).toBe(404);
    expect((await call('POST', '/stock/docs/khong-co/post')).status).toBe(404);
  });
});

describe('consumeForService — điểm nối cho lát cắt thẻ liệu trình', () => {
  // Định mức vật tư nằm ở bảng của lát danh mục; dựng tối thiểu nếu nó chưa chạy.
  function seedConsumable(serviceId: string, productId: string, qty: number, unit: string): void {
    db.exec(`CREATE TABLE IF NOT EXISTS spa_service (
      id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, price INTEGER NOT NULL,
      sale_price INTEGER NOT NULL DEFAULT 0, duration_min INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    db.exec(`CREATE TABLE IF NOT EXISTS spa_service_consumable (
      service_id TEXT NOT NULL, product_id TEXT NOT NULL, qty REAL NOT NULL, unit TEXT NOT NULL,
      PRIMARY KEY (service_id, product_id))`);
    db.prepare('INSERT OR IGNORE INTO spa_service (id, code, name, price, duration_min) VALUES (?, ?, ?, 500000, 60)').run(serviceId, `DV-${serviceId}`, serviceId);
    db.prepare('INSERT OR REPLACE INTO spa_service_consumable (service_id, product_id, qty, unit) VALUES (?, ?, ?, ?)').run(serviceId, productId, qty, unit);
  }

  it('trừ đúng định mức, quy đổi đơn vị, và không sinh move trùng khi gọi lại', () => {
    seedConsumable('dv_goi', P_CHAI, 50, 'ml'); // 50 ml = 0,5 chai cho mỗi buổi
    expect(consumeForService(db, { serviceId: 'dv_goi', qty: 2, refType: 'service_usage', refId: 'usage_1', actorId: STAFF })).toBe(1);
    expect(qtyOf(P_CHAI)).toBe(-1); // 2 buổi × 50 ml = 100 ml = 1 chai, xuất kho

    // Gọi lại cùng (refType, refId): không ghi thêm gì.
    expect(consumeForService(db, { serviceId: 'dv_goi', qty: 2, refType: 'service_usage', refId: 'usage_1' })).toBe(0);
    expect(moveCount()).toBe(1);
    expect(checkStockInvariant(db)).toEqual([]);
  });

  it('dịch vụ chưa khai định mức thì bỏ qua lặng lẽ, không ném lỗi', () => {
    seedConsumable('dv_khac', P_HOP, 1, 'hop');
    expect(consumeForService(db, { serviceId: 'dv_chua_khai', refType: 'service_usage', refId: 'usage_2' })).toBe(0);
    expect(moveCount()).toBe(0);
  });

  it('chạy được bên trong transaction đang mở của bên gọi', () => {
    seedConsumable('dv_goi', P_HOP, 1, 'hop');
    db.transaction(() => {
      consumeForService(db, { serviceId: 'dv_goi', refType: 'service_usage', refId: 'usage_3' });
    })();
    expect(qtyOf(P_HOP)).toBe(-1);
    expect(checkStockInvariant(db)).toEqual([]);
  });
});
