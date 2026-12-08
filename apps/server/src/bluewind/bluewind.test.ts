// [BW] Tài liệu thương hiệu chép vào Kho không ghi đè; công cụ bot tra đơn, tồn kho, kiểm câu chữ.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BRAIN_PATHS } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { openDb } from '../db.js';
import { ensureCatalog, upsertOrder } from '../commerce/repo.js';
import { seedBluewindBrain } from './seed.js';
import { BW_TOOLS } from './tools.js';

const run = (ctx: ServerContext, name: string, args: unknown) => BW_TOOLS.find((t) => t.name === name)!.run(ctx, args as never) as any;
const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) fs.rmSync(d, { recursive: true, force: true }); delete process.env.AIOS_BRAIN_DIR; });

function setup(): ServerContext {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-'));
  tmp.push(dir);
  process.env.AIOS_BRAIN_DIR = path.join(dir, 'brain');
  return { db: openDb(':memory:'), dataDir: dir, log: () => {} };
}

describe('Bluewind', () => {
  it('chép tài liệu thương hiệu, không ghi đè file chủ đã sửa', () => {
    const ctx = setup();
    const voice = path.join(process.env.AIOS_BRAIN_DIR!, ...BRAIN_PATHS.careVoice.split('/'));
    fs.mkdirSync(path.dirname(voice), { recursive: true });
    fs.writeFileSync(voice, 'giọng riêng của chủ');
    const n = seedBluewindBrain(ctx);
    expect(n).toBeGreaterThan(5);
    expect(fs.readFileSync(voice, 'utf8')).toBe('giọng riêng của chủ');
    expect(fs.existsSync(path.join(process.env.AIOS_BRAIN_DIR!, '40 THƯƠNG HIỆU', '42 Bảy quy tắc cứng R1–R7.md'))).toBe(true);
    expect(seedBluewindBrain(ctx)).toBe(0);
  });

  it('tra đơn theo số, tồn kho theo màu/size, kiểm câu chữ', () => {
    const ctx = setup();
    ensureCatalog(ctx.db);
    ctx.db.prepare("UPDATE com_skus SET stock=CASE sku WHEN 'GT-HONG-37' THEN 3 ELSE 10 END").run();
    upsertOrder(ctx.db, {
      channelId: 'shopee', extId: 'SP9', extStatus: 'SHIPPED', status: 'dang-giao', customerName: 'Thu Hà', phone: '0912345678', address: '', province: 'Hà Nội',
      totalVnd: 699000, shippingVnd: 0, discountVnd: 0, paymentMethod: 'COD', cod: true, orderedAt: new Date().toISOString(),
      items: [{ extSkuId: 'x', sellerSku: 'GT-HONG-37', name: 'German Trainer', color: 'Hồng', size: '37', qty: 1, priceVnd: 699000 }],
    } as never);
    const orders = run(ctx, 'bluewind_tra_don', { phone: '+84 912 345 678' });
    expect(orders[0]).toMatchObject({ kenh: 'Shopee', maDon: 'SP9', trangThai: expect.any(String), tongTien: '699.000đ' });
    expect(run(ctx, 'bluewind_tra_don', { phone: '0999999999' })).toMatch(/Chưa thấy/);
    const stock = run(ctx, 'bluewind_ton_kho', { query: 'hồng 37' });
    expect(stock).toHaveLength(1);
    expect(stock[0]).toMatchObject({ mau: 'Hồng', size: '37' });
    const bad = run(ctx, 'bluewind_kiem_cau_chu', { text: 'Giày độn đế êm nhất, đế 4 cm' });
    expect(bad.ok).toBe(false);
    expect(bad.viPham.map((v: { id: string }) => v.id).sort()).toEqual(['R1', 'R2']);
    expect(bad.doCaoDe).toMatch(/SAI/);
    expect(run(ctx, 'bluewind_kiem_cau_chu', { text: 'Đế khoảng 4 cm, tôn dáng khoảng 3 cm, mang vào là thấy dáng khác.' }).ok).toBe(true);
  });
});
