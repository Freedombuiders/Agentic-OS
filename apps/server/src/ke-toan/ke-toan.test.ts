// Phòng Kế toán: đọc ngày/tiền, đoán cột sao kê + sổ MISA, nhập + chống trùng, ghép CRM, tổng quan, dự báo, công nợ, rủi ro, nháp nhắc nợ, MCP, route.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { KtForecast, KtImportPreview, KtImportResult, KtOverview, KtReceivables, KtTransactionList } from '@aios/shared';
import { KE_TOAN_BRAIN_DIR } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { openDb } from '../db.js';
import { forecast, overview, risks } from './finance.js';
import { commitImport, openUpload, previewImport } from './importer.js';
import { createRecurring, createTransaction } from './ledger.js';
import { guessCategory, parseAmount, parseDate } from './parse.js';
import { createReminder, listReminders, receivables, sendReminderToCare } from './receivables.js';
import { keToanRoutes } from './routes.js';
import { saveSettings } from './settings.js';
import { buildAskMessage, listTeam } from './team.js';
import { KE_TOAN_TOOLS } from './tools.js';
import { fmtVnd } from './util.js';

let ctx: ServerContext;
let n = 0;
const TODAY = '2026-12-03';

beforeEach(() => {
  ctx = { db: openDb(':memory:'), dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'kt-')), log: () => {} };
});

/** Khách + hợp đồng + một đợt thanh toán. */
async function addPayment(o: { name?: string; due: string; amount: number; status?: string; paidAt?: string | null; paidVnd?: number | null; label?: string }): Promise<{ paymentId: number; contactId: number; contractId: number }> {
  n++;
  const contactId = Number((await ctx.db.prepare('INSERT INTO crm_contacts (name) VALUES (?)').run(o.name ?? `Khách ${n}`)).lastInsertRowid);
  const contractId = Number((await ctx.db.prepare('INSERT INTO crm_contracts (code, title, contact_id, status) VALUES (?,?,?,?)').run(`HD-${n}`, `Hợp đồng ${n}`, contactId, o.status ?? 'da-ky')).lastInsertRowid);
  const paymentId = Number(
    (await ctx.db.prepare('INSERT INTO crm_payments (contract_id, label, due_date, amount_vnd, paid_at, paid_vnd) VALUES (?,?,?,?,?,?)').run(contractId, o.label ?? 'Đợt 1', o.due, o.amount, o.paidAt ?? null, o.paidVnd ?? null)).lastInsertRowid,
  );
  return { paymentId, contactId, contractId };
}

const VCB_CSV = [
  'SAO KÊ TÀI KHOẢN',
  'Số tài khoản;0011001234567',
  'Ngày giao dịch;Số tham chiếu;Số tiền ghi nợ;Số tiền ghi có;Số dư;Mô tả',
  '05/01/2026;FT26005001;;12.000.000;150.000.000;CONG TY ABC CHUYEN TIEN HOP DONG',
  '06/01/2026;FT26006002;3.500.000;;146.500.000;Thanh toan tien thue van phong thang 1',
  '07/01/2026;FT26007003;1.234.567;;145.265.433;Nop thue GTGT quy 4',
  'Tổng cộng;;4.734.567;12.000.000;;',
].join('\n');

async function misaXlsx(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('S11');
  ws.addRow(['SỔ TIỀN GỬI NGÂN HÀNG']);
  ws.addRow(['Tài khoản: 112']);
  ws.addRow(['Ngày hạch toán', 'Ngày chứng từ', 'Số chứng từ', 'Diễn giải', 'TK đối ứng', 'Số phát sinh', null, 'Số dư']);
  ws.addRow([null, null, null, null, null, 'Nợ', 'Có', 'Tồn']);
  ws.addRow([null, null, null, 'Số dư đầu kỳ', null, null, null, 100_000_000]);
  ws.addRow([new Date(Date.UTC(2026, 0, 5)), new Date(Date.UTC(2026, 0, 4)), 'PT001', 'Thu tiền khách hàng ABC', '131', 12_000_000, null, 112_000_000]);
  ws.addRow([new Date(Date.UTC(2026, 0, 7)), new Date(Date.UTC(2026, 0, 7)), 'PC002', 'Chi tiền lương tháng 12', '334', null, 8_500_000, 103_500_000]);
  ws.addRow([new Date(Date.UTC(2026, 0, 9)), new Date(Date.UTC(2026, 0, 9)), 'PC003', 'Nộp thuế GTGT', '3331', null, 1_200_000, 102_300_000]);
  ws.addRow([null, null, null, 'Cộng phát sinh', null, 12_000_000, 9_700_000, null]);
  ws.addRow(['không phải ngày', null, null, 'dòng rác', null, 5, null, null]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const sumTx = async (where = '1=1') => (await ctx.db.prepare(`SELECT COUNT(*) AS n FROM kt_transactions WHERE deleted_at IS NULL AND ${where}`).get()) as { n: number };

describe('đọc ngày và số tiền', () => {
  it('số tiền các kiểu Việt/Anh', () => {
    expect(parseAmount('1.234.567')).toBe(1_234_567);
    expect(parseAmount('1,234,567')).toBe(1_234_567);
    expect(parseAmount('1.234.567,00')).toBe(1_234_567);
    expect(parseAmount('1,234,567.50')).toBe(1_234_568);
    expect(parseAmount('1 234 567')).toBe(1_234_567);
    expect(parseAmount('-1.234')).toBe(-1234);
    expect(parseAmount('(1.234)')).toBe(-1234);
    expect(parseAmount('12,5')).toBe(13);
    expect(parseAmount('2.500.000 VND')).toBe(2_500_000);
    expect(parseAmount(1234.6)).toBe(1235);
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('-')).toBeNull();
  });
  it('ngày: Date Excel, serial, dd/mm/yyyy, d/m/yy, yyyy-mm-dd, có giờ', () => {
    expect(parseDate(new Date(Date.UTC(2026, 0, 5)))).toBe('2026-01-05');
    expect(parseDate(46027)).toBe('2026-01-05');
    expect(parseDate('05/01/2026')).toBe('2026-01-05');
    expect(parseDate('5-1-2026')).toBe('2026-01-05');
    expect(parseDate('5/1/26')).toBe('2026-01-05');
    expect(parseDate('2026-01-05')).toBe('2026-01-05');
    expect(parseDate('05/01/2026 14:30:12')).toBe('2026-01-05');
    expect(parseDate('13/13/2026')).toBeNull();
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('hello')).toBeNull();
  });
  it('đoán nhóm: thuế khác thuê, theo tài khoản đối ứng', () => {
    expect(guessCategory({ direction: 'chi', description: 'Tiền thuê văn phòng T1' })).toBe('thue-van-phong');
    expect(guessCategory({ direction: 'chi', description: 'Nộp thuế TNCN' })).toBe('thue-phi');
    expect(guessCategory({ direction: 'chi', description: 'Thanh toan tien thue van phong' })).toBe('thue-van-phong');
    expect(guessCategory({ direction: 'chi', description: 'Nop thue GTGT quy 4' })).toBe('thue-phi');
    expect(guessCategory({ direction: 'chi', account: '334', description: 'x' })).toBe('luong');
    expect(guessCategory({ direction: 'chi', account: '3383', description: 'x' })).toBe('thue-phi');
    expect(guessCategory({ direction: 'thu', account: '131', description: 'x' })).toBe('doanh-thu');
    expect(guessCategory({ direction: 'chi', account: '6422', description: 'FACEBOOK ADS' })).toBe('quang-cao');
    expect(guessCategory({ direction: 'chi', account: '6422', description: 'linh tinh' })).toBe('chi-khac');
    expect(guessCategory({ direction: 'chi', account: '112', description: 'x' })).toBe('chuyen-noi-bo');
    expect(guessCategory({ direction: 'chi', description: 'OpenAI API' })).toBe('cong-cu');
    expect(guessCategory({ direction: 'thu', description: 'khach chuyen' })).toBe('doanh-thu');
    expect(guessCategory({ direction: 'chi', description: 'khong ro' })).toBe('chua-phan-loai');
    expect(fmtVnd(186_000_000)).toBe('186tr');
    expect(fmtVnd(1_280_000_000)).toBe('1,28 tỷ');
  });
});

describe('nhập file', () => {
  it('đoán hàng tiêu đề và cột của sao kê kiểu Vietcombank (CSV)', async () => {
    const token = await openUpload(ctx.dataDir, 'vcb.csv', Buffer.from(VCB_CSV, 'utf8'));
    const p = await previewImport(ctx.dataDir, token);
    expect(p.headerRow).toBe(2);
    expect(p.source).toBe('sao-ke');
    expect(p.mapping).toMatchObject({ date: 0, docNo: 1, outflow: 2, inflow: 3, description: 5, amount: null });
    expect(p.sample.length).toBeGreaterThan(0);
    expect(p.columns[0]).toBe('Ngày giao dịch');
  });

  it('đoán cột sổ MISA .xlsx có tiêu đề hai tầng, bỏ dòng cộng và số dư', async () => {
    const token = await openUpload(ctx.dataDir, 'so-tien-gui.xlsx', await misaXlsx());
    const p = await previewImport(ctx.dataDir, token);
    expect(p.source).toBe('so-misa');
    expect(p.headerRow).toBe(3);
    // Nợ = tiền vào, Có = tiền ra (sổ 112). Ngày hạch toán được ưu tiên hơn ngày chứng từ.
    expect(p.mapping).toMatchObject({ date: 0, docNo: 2, description: 3, account: 4, inflow: 5, outflow: 6 });
    const r = await commitImport(ctx.db, ctx.dataDir, { token, sheet: p.sheet, headerRow: p.headerRow, mapping: p.mapping!, source: p.source });
    expect(r.added).toBe(3);
    expect(r.skipped).toBeGreaterThanOrEqual(2);
    const rows = (await ctx.db.prepare('SELECT * FROM kt_transactions ORDER BY date').all()) as { direction: string; amount_vnd: number; category: string; doc_no: string; date: string }[];
    expect(rows.map((x) => [x.date, x.direction, x.amount_vnd, x.category])).toEqual([
      ['2026-01-05', 'thu', 12_000_000, 'doanh-thu'],
      ['2026-01-07', 'chi', 8_500_000, 'luong'],
      ['2026-01-09', 'chi', 1_200_000, 'thue-phi'],
    ]);
    expect(rows[0]!.doc_no).toBe('PT001');
  });

  it('báo rõ khi gửi .xls', async () => {
    await expect(openUpload(ctx.dataDir, 'cu.xls', Buffer.from('x'))).rejects.toThrow(/\.xlsx/);
  });

  it('lưu, chống trùng khi nhập lại, xoá lần nhập thì xoá giao dịch', async () => {
    const run = async () => {
      const token = await openUpload(ctx.dataDir, 'vcb.csv', Buffer.from(VCB_CSV, 'utf8'));
      const p = await previewImport(ctx.dataDir, token);
      return commitImport(ctx.db, ctx.dataDir, { token, sheet: p.sheet, headerRow: p.headerRow, mapping: p.mapping!, source: p.source });
    };
    const a = await run();
    expect(a).toMatchObject({ added: 3, duplicates: 0, skipped: 1 });
    const b = await run();
    expect(b).toMatchObject({ added: 0, duplicates: 3 });
    expect((await sumTx()).n).toBe(3);
    const cats = (await ctx.db.prepare('SELECT category FROM kt_transactions ORDER BY date').all()) as { category: string }[];
    expect(cats.map((c) => c.category)).toEqual(['doanh-thu', 'thue-van-phong', 'thue-phi']);
    expect(fs.readdirSync(path.join(ctx.dataDir, 'ke-toan', 'imports')).some((f) => f.startsWith(`${a.importId}-`))).toBe(true);
  });

  it('hai dòng giống hệt trong cùng file đều được giữ', async () => {
    const csv = ['Ngày;Số tiền;Diễn giải', '01/02/2026;-50.000;Cafe', '01/02/2026;-50.000;Cafe'].join('\n');
    const token = await openUpload(ctx.dataDir, 'a.csv', Buffer.from(csv));
    const p = await previewImport(ctx.dataDir, token);
    expect(p.mapping).toMatchObject({ date: 0, amount: 1, description: 2 });
    const r = await commitImport(ctx.db, ctx.dataDir, { token, sheet: p.sheet, headerRow: p.headerRow, mapping: p.mapping!, source: 'sao-ke' });
    expect(r.added).toBe(2);
    const token2 = await openUpload(ctx.dataDir, 'a.csv', Buffer.from(csv));
    const r2 = await commitImport(ctx.db, ctx.dataDir, { token: token2, sheet: p.sheet, headerRow: p.headerRow, mapping: p.mapping!, source: 'sao-ke' });
    expect(r2).toMatchObject({ added: 0, duplicates: 2 });
  });

  it('ghép tiền vào với đợt CRM (không sửa CRM)', async () => {
    const pay = await addPayment({ due: '2026-01-10', amount: 12_000_000 });
    const other = await addPayment({ due: '2026-06-10', amount: 12_000_000 }); // quá xa ngày
    const draft = await addPayment({ due: '2026-01-10', amount: 12_000_000, status: 'nhap' }); // hợp đồng nháp
    const before = await ctx.db.prepare('SELECT * FROM crm_payments ORDER BY id').all();
    const token = await openUpload(ctx.dataDir, 'vcb.csv', Buffer.from(VCB_CSV));
    const p = await previewImport(ctx.dataDir, token);
    const r = await commitImport(ctx.db, ctx.dataDir, { token, sheet: p.sheet, headerRow: p.headerRow, mapping: p.mapping!, source: p.source });
    expect(r.matchedCrm).toBe(1);
    const t = (await ctx.db.prepare("SELECT crm_payment_id FROM kt_transactions WHERE direction='thu'").get()) as { crm_payment_id: number };
    expect(t.crm_payment_id).toBe(pay.paymentId);
    expect(other.paymentId).not.toBe(t.crm_payment_id);
    expect(draft.paymentId).not.toBe(t.crm_payment_id);
    expect(await ctx.db.prepare('SELECT * FROM crm_payments ORDER BY id').all()).toEqual(before);
  });
});

describe('tổng quan', () => {
  it('doanh thu không tính hai lần: CRM đã thu + tiền vào khớp CRM chỉ tính một lần', async () => {
    await saveSettings(ctx.db, { openingCashVnd: 100_000_000, openingDate: '2026-11-01' });
    const pay = await addPayment({ due: '2026-12-01', amount: 50_000_000, paidAt: '2026-12-01', paidVnd: 50_000_000 });
    await ctx.db.prepare("INSERT INTO kt_transactions (date, direction, amount_vnd, category, source, crm_payment_id) VALUES ('2026-12-02','thu',50000000,'doanh-thu','sao-ke',?)").run(pay.paymentId);
    await createTransaction(ctx.db, { date: '2026-12-02', direction: 'thu', amountVnd: 10_000_000, category: 'doanh-thu', description: 'khách lẻ' });
    await createTransaction(ctx.db, { date: '2026-12-02', direction: 'chi', amountVnd: 20_000_000, category: 'luong' });
    await createTransaction(ctx.db, { date: '2026-12-02', direction: 'chi', amountVnd: 5_000_000, category: 'chuyen-noi-bo' });
    const o = await overview(ctx.db, '2026-12', TODAY);
    expect(o.revenueVnd).toBe(60_000_000);
    expect(o.costVnd).toBe(20_000_000);
    expect(o.profitVnd).toBe(40_000_000);
    expect(o.marginPct).toBeCloseTo(66.7, 1);
    expect(o.cashVnd).toBe(100_000_000 + 50_000_000 + 10_000_000 - 20_000_000 - 5_000_000);
    expect(o.monthly).toHaveLength(12);
    expect(o.monthly[11]!.month).toBe('2026-12');
    expect(o.costBreakdown[0]).toMatchObject({ category: 'luong', amountVnd: 20_000_000 });
  });

  it('tiền null khi chưa có số dư đầu kỳ', async () => {
    const o = await overview(ctx.db, '2026-12', TODAY);
    expect(o.cashVnd).toBeNull();
    expect(o.runwayMonths).toBeNull();
  });

  it('quảng cáo Meta không tính hai lần khi sổ đã có khoản quảng cáo; chỉ cộng cấp chiến dịch', async () => {
    await ctx.db.prepare("INSERT INTO mkt_ad_accounts (id, external_id, name, currency) VALUES ('a1','x1','TK chính','VND')").run();
    await ctx.db.prepare("INSERT INTO mkt_ad_accounts (id, external_id, name, currency) VALUES ('a2','x2','TK USD','USD')").run();
    const ins = ctx.db.prepare('INSERT INTO mkt_ad_daily (account_id, level, external_id, day, name, spend) VALUES (?,?,?,?,?,?)');
    await ins.run('a1', 'campaign', 'c1', '2026-12-01', 'C1', 6_000_000);
    await ins.run('a1', 'campaign', 'c2', '2026-12-02', 'C2', 4_000_000);
    await ins.run('a1', 'adset', 's1', '2026-12-01', 'S1', 6_000_000); // cùng tiền ở cấp nhóm: không cộng
    await ins.run('a2', 'campaign', 'c9', '2026-12-01', 'U', 999_000_000); // USD: bỏ qua
    let o = await overview(ctx.db, '2026-12', TODAY);
    expect(o.costVnd).toBe(10_000_000);
    expect(o.notes.join(' ')).toMatch(/Meta Ads/);
    expect(o.notes.join(' ')).toMatch(/TK USD/);
    await createTransaction(ctx.db, { date: '2026-12-03', direction: 'chi', amountVnd: 8_000_000, category: 'quang-cao', description: 'Facebook ads' });
    o = await overview(ctx.db, '2026-12', TODAY);
    expect(o.costVnd).toBe(8_000_000);
    expect(o.notes.join(' ')).not.toMatch(/lấy từ Meta Ads/);
  });
});

describe('dự báo 13 tuần', () => {
  it('thiếu số dư: không dựng tuần, nói thiếu gì', async () => {
    const f = await forecast(ctx.db, TODAY);
    expect(f.startCashVnd).toBeNull();
    expect(f.weeks).toEqual([]);
    expect(f.missing.join(' ')).toMatch(/số dư/);
  });

  it('khoản định kỳ và đợt quá hạn / sắp tới theo ba kịch bản', async () => {
    await saveSettings(ctx.db, { openingCashVnd: 100_000_000, openingDate: '2026-11-30', safeCashVnd: 80_000_000 });
    await createRecurring(ctx.db, { label: 'Lương', direction: 'chi', category: 'luong', amountVnd: 30_000_000, cadence: 'thang', day: 5 });
    await addPayment({ due: '2026-11-13', amount: 40_000_000, label: 'Đợt 2' }); // quá hạn 20 ngày
    await addPayment({ due: '2026-12-20', amount: 10_000_000 }); // sắp tới
    await addPayment({ due: '2026-06-01', amount: 99_000_000 }); // quá hạn > 90 ngày: bỏ
    const f: KtForecast = await forecast(ctx.db, TODAY);
    expect(f.weeks).toHaveLength(13);
    expect(f.weeks[0]!.weekStart).toBe('2026-11-30');
    expect(f.startCashVnd).toBe(100_000_000);
    expect(f.weeks[0]!.outVnd).toBe(30_000_000); // lương 5/12
    expect(f.weeks[0]!.notes).toContain('Lương');
    expect(f.weeks[1]!.inVnd).toBe(40_000_000); // quá hạn thu ở tuần 2
    expect(f.weeks[0]!.base).toBe(70_000_000);
    expect(f.weeks[1]!.base).toBe(110_000_000);
    expect(f.weeks[1]!.worst).toBe(70_000_000); // xấu: quá hạn không thu
    expect(f.weeks[0]!.best).toBe(110_000_000); // tốt: quá hạn thu ngay tuần 1
    expect(f.weeks[2]!.inVnd).toBe(10_000_000);
    expect(f.weeks[2]!.worst).toBe(70_000_000); // trễ 14 ngày: chưa về
    expect(f.weeks[4]!.worst).toBe(f.weeks[3]!.worst + 10_000_000); // đợt 20/12 về sau 14 ngày
    expect(f.minBase!.cashVnd).toBe(Math.min(...f.weeks.map((w) => w.base)));
    expect(f.minWorst!.cashVnd).toBeLessThanOrEqual(f.minBase!.cashVnd);
    expect(f.assumptions.join(' ')).toMatch(/trên 90 ngày/);
    expect(f.missing.join(' ')).toMatch(/sao kê/);
  });
});

describe('công nợ', () => {
  it('xếp theo tuổi nợ, bỏ hợp đồng nháp/huỷ và đợt đã thu', async () => {
    await addPayment({ due: '2026-12-10', amount: 10_000_000 });
    await addPayment({ due: '2026-11-20', amount: 10_000_000 });
    await addPayment({ due: '2026-10-20', amount: 10_000_000 });
    await addPayment({ due: '2026-09-20', amount: 10_000_000 });
    await addPayment({ due: '2026-06-01', amount: 10_000_000 });
    await addPayment({ due: '2026-06-01', amount: 10_000_000, status: 'nhap' });
    await addPayment({ due: '2026-06-01', amount: 10_000_000, status: 'huy' });
    await addPayment({ due: '2026-06-01', amount: 10_000_000, paidAt: '2026-06-05', paidVnd: 10_000_000 });
    await addPayment({ due: '2026-11-01', amount: 10_000_000, paidVnd: 4_000_000 }); // thu một phần
    const r: KtReceivables = await receivables(ctx.db, TODAY);
    expect(r.items).toHaveLength(6);
    expect(r.items[0]!.bucket).toBe('tren-90');
    expect(Object.fromEntries(r.buckets.map((b) => [b.id, b.count]))).toEqual({ 'trong-han': 1, '1-30': 1, '31-60': 2, '61-90': 1, 'tren-90': 1 });
    expect(r.totalVnd).toBe(56_000_000);
    expect(r.overdueVnd).toBe(46_000_000);
    expect(r.items.find((i) => i.paidVnd === 4_000_000)!.remainingVnd).toBe(6_000_000);
  });
});

describe('rủi ro', () => {
  it('no-qua-han, tien-duoi-nguong, thieu-nguon', async () => {
    await saveSettings(ctx.db, { openingCashVnd: 100_000_000, openingDate: '2026-11-30', safeCashVnd: 80_000_000 });
    await createRecurring(ctx.db, { label: 'Lương', direction: 'chi', category: 'luong', amountVnd: 30_000_000, cadence: 'thang', day: 5 });
    await addPayment({ name: 'A', due: '2026-09-20', amount: 100_000_000 }); // 74 ngày
    await addPayment({ name: 'B', due: '2026-10-20', amount: 60_000_000 }); // 44 ngày
    await addPayment({ name: 'C', due: '2026-10-25', amount: 26_000_000 });
    const rs = await risks(ctx.db, TODAY);
    const noi = rs.find((r) => r.id === 'no-qua-han')!;
    expect(noi.level).toBe('cao');
    expect(noi.title).toBe('3 khách nợ quá hạn > 30 ngày · 186tr');
    expect(noi.to).toBe('/accounting/receivables');
    const th = rs.find((r) => r.id === 'tien-duoi-nguong')!;
    expect(th.level).toBe('cao');
    expect(th.to).toBe('/accounting/overview');
    expect(rs.find((r) => r.id === 'thieu-nguon-so-du')).toBeUndefined();
    expect(rs.find((r) => r.id === 'thieu-nguon-ngan-hang')!.level).toBe('thong-tin');
    expect(rs.find((r) => r.id === 'thieu-nguon-dinh-ky')).toBeUndefined();
    // sắp xếp: cao trước
    expect(rs[0]!.level).toBe('cao');
  });

  it('thieu-nguon đủ ba nguồn khi chưa nhập gì; sao-ke-cu khi sao kê cũ', async () => {
    let rs = await risks(ctx.db, TODAY);
    expect(rs.map((r) => r.id).sort()).toEqual(['thieu-nguon-dinh-ky', 'thieu-nguon-ngan-hang', 'thieu-nguon-so-du']);
    const token = await openUpload(ctx.dataDir, 'vcb.csv', Buffer.from(VCB_CSV));
    const p = await previewImport(ctx.dataDir, token);
    await commitImport(ctx.db, ctx.dataDir, { token, sheet: p.sheet, headerRow: p.headerRow, mapping: p.mapping!, source: p.source });
    rs = await risks(ctx.db, TODAY);
    expect(rs.find((r) => r.id === 'sao-ke-cu')!.level).toBe('vua');
  });
});

describe('nháp nhắc nợ → Chăm sóc Zalo', () => {
  async function seedZalo(contactId: number) {
    await ctx.db.prepare("INSERT INTO zalo_accounts (id, label) VALUES ('acc1','Nick')").run();
    const tid = Number((await ctx.db.prepare("INSERT INTO zalo_threads (account_id, peer_id, kind, name) VALUES ('acc1','u1','dm','Khách')").run()).lastInsertRowid);
    const cid = Number((await ctx.db.prepare('INSERT INTO care_conversations (thread_id) VALUES (?)').run(tid)).lastInsertRowid);
    await ctx.db.prepare("INSERT INTO crm_contact_links (contact_id, channel, account_id, peer_id) VALUES (?, 'zalo', 'acc1', 'u1')").run(contactId);
    return cid;
  }

  it('chuyển nháp thành care_drafts, thay nháp đang mở, ghi nhật ký', async () => {
    const { paymentId, contactId } = await addPayment({ due: '2026-10-20', amount: 60_000_000 });
    const conv = await seedZalo(contactId);
    await ctx.db.prepare("INSERT INTO care_drafts (conversation_id, text, source) VALUES (?, 'cũ', 'bot')").run(conv);
    expect((await receivables(ctx.db, TODAY)).items[0]!.hasZalo).toBe(true);
    const rem = await createReminder(ctx.db, { paymentId, level: 2, text: 'Chào anh, nhắc anh đợt 1 ạ.' });
    expect(rem.createdBy).toBe('chu');
    expect(rem.status).toBe('nhap');
    const sent = await sendReminderToCare(ctx, rem.id);
    expect(sent.status).toBe('da-chuyen');
    expect(sent.careDraftId).not.toBeNull();
    const drafts = (await ctx.db.prepare('SELECT status, source, text FROM care_drafts ORDER BY id').all()) as { status: string; source: string; text: string }[];
    expect(drafts).toEqual([
      { status: 'superseded', source: 'bot', text: 'cũ' },
      { status: 'open', source: 'ke-toan', text: 'Chào anh, nhắc anh đợt 1 ạ.' },
    ]);
    const act = (await ctx.db.prepare("SELECT kind, reason FROM care_activity WHERE conversation_id = ?").get(conv)) as { kind: string; reason: string };
    expect(act).toEqual({ kind: 'reply-draft', reason: 'Kế toán: nháp nhắc nợ' });
    await expect((async () => await sendReminderToCare(ctx, rem.id))()).rejects.toThrow(/đã được xử lý/);
    expect(await listReminders(ctx.db, 'da-chuyen')).toHaveLength(1);
  });

  it('409 khi khách chưa nối hội thoại Zalo', async () => {
    const { paymentId } = await addPayment({ due: '2026-10-20', amount: 60_000_000 });
    const rem = await createReminder(ctx.db, { paymentId, level: 1, text: 'nhắc' });
    await expect((async () => await sendReminderToCare(ctx, rem.id))()).rejects.toThrow(/Khách chưa nối hội thoại Zalo ở Chăm sóc/);
  });
});

describe('đội bot và MCP', () => {
  it('team báo vai chưa gán bot; lời giao việc dặn gọi ke_toan_huong_dan', async () => {
    const t = await listTeam(ctx);
    expect(t).toHaveLength(4);
    expect(t[0]!.problem).toMatch(/Chưa chọn bot/);
    const msg = await buildAskMessage(ctx, { role: 'cong-no', note: '', paymentId: undefined });
    expect(msg).toMatch(/ke_toan_huong_dan/);
    expect(msg).toMatch(/NHÁP/);
    expect(msg).toMatch(/nhac-no-zalo/);
  });

  it('công cụ MCP: nhắc nợ nháp do bot tạo, hướng dẫn có đường dẫn skill', async () => {
    const names = KE_TOAN_TOOLS.map((x) => x.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(expect.arrayContaining(['ke_toan_huong_dan', 'ke_toan_tong_quan', 'ke_toan_dong_tien', 'ke_toan_cong_no', 'ke_toan_so_thu_chi', 'ke_toan_rui_ro', 'ke_toan_nhac_no_nhap']));
    const run = (name: string, args: unknown) => {
      const t = KE_TOAN_TOOLS.find((x) => x.name === name)!;
      return t.run(ctx, t.schema.parse(args) as never);
    };
    const { paymentId } = await addPayment({ due: '2026-10-20', amount: 60_000_000 });
    const out = (await run('ke_toan_nhac_no_nhap', { paymentId, level: 1, text: 'Nhắc nhẹ' })) as { reminder: { createdBy: string; status: string } };
    expect(out.reminder).toMatchObject({ createdBy: 'bot', status: 'nhap' });
    const g = (await run('ke_toan_huong_dan', { role: 'cong-no' })) as { roles: { skills: { path: string }[] }[]; rules: string[] };
    expect(g.roles).toHaveLength(1);
    expect(g.roles[0]!.skills.map((s) => s.path)).toContain(`${KE_TOAN_BRAIN_DIR}/nhac-no-zalo/SKILL.md`);
    expect(g.roles[0]!.skills.map((s) => s.path)).toContain(`${KE_TOAN_BRAIN_DIR}/kiem-tra-chong-bia/SKILL.md`);
    const cn = (await run('ke_toan_cong_no', { onlyOverdue: true })) as { items: unknown[] };
    expect(cn.items).toHaveLength(1);
    expect(((await run('ke_toan_so_thu_chi', {})) as { total: number }).total).toBe(0);
    expect(() => KE_TOAN_TOOLS.find((x) => x.name === 'ke_toan_so_thu_chi')!.schema.parse({ limit: 500 })).toThrow();
  });
});

describe('route /api/ke-toan', () => {
  it('xem trước + lưu file CSV, tải lại thì trùng; sổ, cài đặt, định kỳ', async () => {
    const app = keToanRoutes(ctx);
    const upload = async (url: string) => {
      const fd = new FormData();
      fd.set('file', new Blob([VCB_CSV], { type: 'text/csv' }), 'sao-ke.csv');
      return app.request(url, { method: 'POST', body: fd });
    };
    const res = await upload('/imports/preview');
    expect(res.status).toBe(200);
    const p = (await res.json()) as KtImportPreview;
    expect(p.mapping).not.toBeNull();
    expect(p.headerRow).toBe(2);
    // xem lại cùng token với hàng tiêu đề khác
    const again = await app.request(`/imports/preview?token=${p.token}&headerRow=0`, { method: 'POST' });
    expect(again.status).toBe(200);
    const commit = (token: string) =>
      app.request('/imports/commit', { method: 'POST', body: JSON.stringify({ token, sheet: p.sheet, headerRow: p.headerRow, mapping: p.mapping, source: p.source }) });
    const r1 = (await (await commit(p.token)).json()) as KtImportResult;
    expect(r1).toMatchObject({ added: 3, duplicates: 0 });
    const p2 = (await (await upload('/imports/preview')).json()) as KtImportPreview;
    const r2 = (await (await commit(p2.token)).json()) as KtImportResult;
    expect(r2).toMatchObject({ added: 0, duplicates: 3 });
    expect((await commit('khong-co')).status).toBe(410);

    const list = (await (await app.request('/transactions?direction=chi')).json()) as KtTransactionList;
    expect(list.total).toBe(2);
    expect(list.sumChiVnd).toBe(4_734_567);
    const txId = list.items[0]!.id;
    const patched = (await (await app.request(`/transactions/${txId}`, { method: 'PATCH', body: JSON.stringify({ category: 'cong-cu' }) })).json()) as { category: string; description: string };
    expect(patched.category).toBe('cong-cu');
    expect(patched.description).not.toBe('');
    expect((await app.request(`/transactions/${txId}`, { method: 'DELETE' })).status).toBe(200);
    expect(((await (await app.request('/transactions')).json()) as KtTransactionList).total).toBe(2);
    expect((await app.request('/transactions', { method: 'POST', body: JSON.stringify({ date: 'x', direction: 'thu', amountVnd: 1 }) })).status).toBe(400);
    expect((await app.request('/imports/preview', { method: 'POST' })).status).toBe(400);

    const s = (await (await app.request('/settings', { method: 'PUT', body: JSON.stringify({ openingCashVnd: 5_000_000, openingDate: '2026-01-01', bots: { truong: 'b1' } }) })).json()) as { openingCashVnd: number; bots: Record<string, string> };
    expect(s.openingCashVnd).toBe(5_000_000);
    expect(s.bots).toMatchObject({ truong: 'b1', 'cong-no': '' });
    expect((await app.request('/settings', { method: 'PUT', body: JSON.stringify({ regime: 'sai' }) })).status).toBe(400);
    expect((await app.request('/recurring', { method: 'POST', body: JSON.stringify({ label: 'Thuê', amountVnd: 10_000_000 }) })).status).toBe(201);
    const o = (await (await app.request('/overview?month=2026-01')).json()) as KtOverview;
    expect(o.month).toBe('2026-01');
    expect((await app.request('/overview?month=abc')).status).toBe(400);
    expect((await app.request('/forecast')).status).toBe(200);
    expect((await app.request('/receivables')).status).toBe(200);
    expect((await app.request('/payables?days=45')).status).toBe(200);
    expect((await app.request('/risks')).status).toBe(200);
    expect(((await (await app.request('/team')).json()) as unknown[]).length).toBe(4);
    const del = await app.request(`/imports/${r1.importId}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(((await (await app.request('/transactions')).json()) as KtTransactionList).total).toBe(0);
    const ask = await app.request('/ask', { method: 'POST', body: JSON.stringify({ role: 'cong-no' }) });
    expect(ask.status).toBe(409);
  });
});
