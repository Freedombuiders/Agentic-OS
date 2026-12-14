// Báo cáo tình trạng theo buổi: cùng bộ test trên SQLite cũ và Postgres (PGlite), qua HTTP như web gọi.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spaScalpGrade, type SpaCardUseResult, type SpaSessionReport } from '@aios/shared';
import { SPA_BACKENDS, seedStaff, type SpaTestBackend } from '../testkit.js';
import { spaCardRoutes } from './routes.js';

const STAFF = 'st_test';
const CUS = 'cus_1';
const png = (w: number, h: number) => {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};

describe('spaScalpGrade', () => {
  it('xếp hạng theo ngưỡng đọc được trên báo cáo máy soi', () => {
    expect([90, 84, 80, 76, 65, 60, 58, 53, 50, 40].map(spaScalpGrade)).toEqual(['A', 'A', 'A', 'B', 'B', 'B', 'C', 'C', 'C', 'D']);
  });
});

describe.each(SPA_BACKENDS)('báo cáo tình trạng theo buổi — %s', (_name, make) => {
  let b: SpaTestBackend;
  let dir: string;
  let a: Hono;
  let readOnly: Hono;
  let cardId: string;

  beforeEach(async () => {
    b = await make();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spa-report-'));
    const ctx = { ...b.ctx, dataDir: dir };
    a = b.app((x) => x.route('/', spaCardRoutes(ctx, b.stores)), ['package.create', 'card.view', 'card.issue', 'card.session.use', 'card.session.void']);
    readOnly = b.app((x) => x.route('/', spaCardRoutes(ctx, b.stores)), ['card.view']);
    await seedStaff(b, STAFF);
    await b.insert('spa_customer', { id: CUS, code: 'KH-00001', full_name: 'Thanh Hằng', phone: '0912345678', branch_id: 'br_main' });
    await b.insert('spa_service', { id: 'dv_1', code: 'DV-00001', name: 'Phục hồi nang tóc', price: 1_000_000, duration_min: 60 });
    await b.insert('spa_service', { id: 'dv_2', code: 'DV-00002', name: 'Gội dưỡng', price: 200_000, duration_min: 30 });
    const pkg = await b.stores.cards.createPackage(
      {
        name: 'Liệu trình hồi phục 12 buổi',
        face_value: 12_000_000,
        sale_price: 12_000_000,
        services: [
          { service_id: 'dv_1', sessions: 12, unit_price: 1_000_000 },
          { service_id: 'dv_2', sessions: 12, unit_price: 0 },
        ],
      } as never,
      STAFF,
    );
    const orderId = randomUUID();
    await b.insert('spa_order', {
      id: orderId, code: 'ĐH-T1', customer_id: CUS, kind: 'ban', subtotal: 12_000_000, total: 12_000_000,
      paid: 12_000_000, debt: 0, status: 'da_thanh_toan', created_by: STAFF, ordered_at: new Date().toISOString(),
    });
    await b.insert('spa_order_line', {
      id: randomUUID(), order_id: orderId, kind: 'goi_lieu_trinh', package_id: pkg.id, name_snapshot: 'Gói',
      unit_price: 12_000_000, qty: 1, amount: 12_000_000,
    });
    cardId = (await b.stores.cards.issueCardsForOrder(orderId, STAFF))[0]!.id;
  });
  afterEach(async () => {
    await b.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const json = (app: Hono, method: string, p: string, body?: unknown) =>
    app.request(p, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const upload = (p: string, fields: Record<string, string>, n = 1) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    for (let i = 0; i < n; i++) fd.append('files', new File([Buffer.from(png(4, 3))], `a${i}.png`));
    return a.request(p, { method: 'POST', body: fd });
  };
  const files = () => {
    const d = path.join(dir, 'spa-session-media');
    return fs.existsSync(d) ? fs.readdirSync(d) : [];
  };
  /** Check-in một buổi trừ cả hai dịch vụ: một đơn trừ buổi, hai dòng usage. */
  const checkIn = async (): Promise<SpaCardUseResult> => {
    const items = await b.stores.cards.cardItems(cardId);
    const r = await json(a, 'POST', `/cards/${cardId}/use`, { items: items.map((i) => ({ card_item_id: i.id, staff_id: STAFF })) });
    expect(r.status).toBe(200);
    return (await r.json()) as SpaCardUseResult;
  };

  it('ghi điểm 4 vùng, ảnh thực tế + ảnh soi; hai dịch vụ cùng buổi chung một báo cáo', async () => {
    const visit = await checkIn();
    expect(visit.usages).toHaveLength(2);

    const put = await json(a, 'PUT', `/cards/${cardId}/visits/${visit.order_id}/report`, {
      scan_code: '115831497461955',
      scan_score: 70,
      scan_type: 'DIBL-H',
      note: 'Da đầu bớt dầu so với buổi trước',
      metrics: [
        { zone: 'tran', metric: 'ba_nhon', score: 90 },
        { zone: 'dinh', metric: 'rung_toc', score: 58 },
      ],
    });
    expect(put.status).toBe(200);
    const rep = (await put.json()) as SpaSessionReport;
    expect(rep).toMatchObject({ order_id: visit.order_id, seq: 1, scan_code: '115831497461955', scan_score: 70, scan_type: 'DIBL-H' });
    expect(rep.metrics).toHaveLength(2);

    // Ghi lại = thay cả bộ điểm, không cộng dồn.
    const again = (await (
      await json(a, 'PUT', `/cards/${cardId}/visits/${visit.order_id}/report`, { metrics: [{ zone: 'phai', metric: 'lao_hoa', score: 86 }] })
    ).json()) as SpaSessionReport;
    expect(again.id).toBe(rep.id);
    expect(again.metrics).toEqual([{ zone: 'phai', metric: 'lao_hoa', score: 86 }]);
    expect(again.scan_code).toBeNull();

    expect((await upload(`/cards/${cardId}/visits/${visit.order_id}/report/photos`, { kind: 'thuc_te' }, 2)).status).toBe(201);
    const soi = await upload(`/cards/${cardId}/visits/${visit.order_id}/report/photos`, { kind: 'soi', zone: 'dinh' });
    expect(soi.status).toBe(201);
    const withPhotos = (await soi.json()) as SpaSessionReport;
    expect(withPhotos.photos.map((p) => [p.kind, p.zone])).toEqual([['soi', 'dinh'], ['thuc_te', null], ['thuc_te', null]]);
    expect(withPhotos.photos[0]!).toMatchObject({ width: 4, height: 3 });
    expect(files()).toHaveLength(3);

    const list = (await (await readOnly.request(`/cards/${cardId}/reports`)).json()) as { items: SpaSessionReport[] };
    expect(list.items).toHaveLength(1);
    expect(list.items[0]!.photos).toHaveLength(3);

    // Ảnh đọc được với quyền xem thẻ.
    const img = await readOnly.request(withPhotos.photos[0]!.url.replace('/api/spa', ''));
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type')).toBe('image/png');

    // Xoá ảnh: mất cả hàng lẫn file.
    const del = await a.request(`/cards/${cardId}/report-photos/${withPhotos.photos[0]!.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(((await del.json()) as SpaSessionReport).photos).toHaveLength(2);
    expect(files()).toHaveLength(2);

    expect((await b.rows('spa_audit_log', { entity: 'spa_session_report', entity_id: rep.id })).map((r) => r.action).sort()).toEqual(['create', 'update']);
  });

  it('chặn: ảnh soi thiếu vùng, điểm ngoài 0–100, đơn không thuộc thẻ, buổi đã huỷ, người chỉ có quyền xem', async () => {
    const visit = await checkIn();
    const base = `/cards/${cardId}/visits/${visit.order_id}/report`;

    expect((await upload(`${base}/photos`, { kind: 'soi' })).status).toBe(400);
    expect(files()).toEqual([]); // file đã ghi bị dọn khi DB từ chối
    expect((await json(a, 'PUT', base, { metrics: [{ zone: 'tran', metric: 'ba_nhon', score: 101 }] })).status).toBe(400);
    expect(
      (await json(a, 'PUT', base, { metrics: [{ zone: 'tran', metric: 'ba_nhon', score: 1 }, { zone: 'tran', metric: 'ba_nhon', score: 2 }] })).status,
    ).toBe(400);
    expect((await json(a, 'PUT', `/cards/${cardId}/visits/khong-co/report`, { metrics: [] })).status).toBe(404);
    expect((await json(readOnly, 'PUT', base, { metrics: [] })).status).toBe(403);

    for (const u of visit.usages) {
      expect((await json(a, 'POST', `/cards/${cardId}/usages/${u.id}/void`, { reason: 'Bấm nhầm' })).status).toBe(200);
    }
    expect((await json(a, 'PUT', base, { metrics: [] })).status).toBe(409);
    expect((await b.rows('spa_session_report', {})).length).toBe(0);
  });
});
