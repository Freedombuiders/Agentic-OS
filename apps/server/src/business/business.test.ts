import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BMC_INTERVIEW, RECORD_PATHS, type BmcData } from '@aios/shared';
import { addBot, makeKit, type Kit } from '../brain/testkit.js';
import { readRecord, renderView } from '../brain/records.js';
import { BMC_BOT_SETTING } from './bot.js';
import { buildBmcMessage } from './message.js';
import { BMC_TOOLS } from './tools.js';
import { settingsOf } from '../pg/settings.js';

const T = (n: string) => BMC_TOOLS.find((t) => t.name === n)!;
const run = (n: string, raw: unknown, kit: Kit) => {
  const t = T(n);
  const p = t.schema.safeParse(raw);
  if (!p.success) throw new Error(`schema: ${p.error.issues[0]?.message}`);
  return Promise.resolve((t.run as (c: unknown, a: unknown) => unknown)(kit.ctx, p.data));
};
const bmc = async (kit: Kit) => await readRecord(kit.ctx, 'chinh', RECORD_PATHS.bmc);

let kit: Kit;
beforeEach(() => {
  kit = makeKit();
  addBot(kit.ctx, 'b1', 'business-model');
  addBot(kit.ctx, 'b2', 'khac');
  void settingsOf(kit.ctx.db).set(BMC_BOT_SETTING, 'b1');
});
afterEach(async () => await kit.cleanup());

const Q = BMC_INTERVIEW;
const rec = (phongVan?: Record<string, string>): BmcData => ({ ten: 'X', ...Object.fromEntries(['keyPartners', 'keyActivities', 'keyResources', 'valuePropositions', 'customerRelationships', 'channels', 'customerSegments', 'costStructure', 'revenueStreams'].map((b) => [b, []])), phongVan }) as BmcData;

describe('buildBmcMessage', () => {
  it('fill: liệt kê câu hỏi, đánh dấu chưa trả lời, kèm lời nhắn', () => {
    const m = buildBmcMessage({ mode: 'fill', note: 'ưu tiên khách B2B', record: rec({ gt1: 'Founder OS' }), questions: Q });
    expect(m).toContain('ĐIỀN CANVAS');
    expect(m).toContain('→ Founder OS');
    expect(m).toContain('(chưa trả lời)');
    expect(m).toContain('ưu tiên khách B2B');
  });
  it('interview: nêu câu đã trả lời và bỏ qua', () => {
    const m = buildBmcMessage({ mode: 'interview', note: '', record: rec({ gt1: 'a', gt2: 'b' }), questions: Q });
    expect(m).toContain('PHỎNG VẤN');
    expect(m).toContain(`Đã trả lời (2/${Q.length}): gt1, gt2`);
    expect(m).not.toContain('[gt1] Doanh nghiệp');
    expect(m).toContain('[cs1]');
  });
  it('block: chỉ khối được chọn', () => {
    const m = buildBmcMessage({ mode: 'block', block: 'channels', note: '', record: null, questions: Q });
    expect(m).toContain('Kênh');
    expect(m).toContain('channels');
    expect(m).toContain('đang trống');
  });
});

describe('bmc_doc / bmc_ghi', () => {
  it('chưa có hồ sơ: báo và liệt kê mọi câu', async () => {
    const r = (await run('bmc_doc', {}, kit)) as { exists: boolean; unanswered: unknown[] };
    expect(r.exists).toBe(false);
    expect(r.unanswered).toHaveLength(Q.length);
  });

  it('tạo, thay, nối bỏ trùng, gộp phỏng vấn; bmc_doc liệt kê câu còn thiếu', async () => {
    const c = (await run('bmc_ghi', { bot: 'business-model', ten: 'Founder OS', khoi: { channels: [{ text: 'YouTube' }] }, phong_van: { gt1: 'Founder OS' } }, kit)) as { ok: boolean; hash: string; state: string };
    expect(c).toMatchObject({ ok: true, state: 'nhap' });
    expect(((await bmc(kit)).data as BmcData).channels[0]).toMatchObject({ text: 'YouTube', xacNhan: 'gia-dinh' });

    const r1 = (await run('bmc_ghi', { bot: 'business-model', hash: c.hash, khoi: { channels: [{ text: 'Zalo' }] } }, kit)) as { hash: string };
    expect(((await bmc(kit)).data as BmcData).channels.map((i) => i.text)).toEqual(['Zalo']);

    const r2 = (await run('bmc_ghi', { bot: 'business-model', hash: r1.hash, che_do: 'them', khoi: { channels: [{ text: 'zalo' }, { text: 'Facebook' }] }, phong_van: { gt2: 'bán OS' }, trang_thai: 'cho-duyet' }, kit)) as { hash: string; state: string; revision: number };
    const d = (await bmc(kit)).data as BmcData;
    expect(d.channels.map((i) => i.text)).toEqual(['Zalo', 'Facebook']);
    expect(d.phongVan).toEqual({ gt1: 'Founder OS', gt2: 'bán OS' });
    expect(r2.state).toBe('cho-duyet');

    const doc = (await run('bmc_doc', {}, kit)) as { exists: boolean; hash: string; unanswered: Array<{ id: string }>; noi_dung: string };
    expect(doc.hash).toBe(r2.hash);
    expect(doc.unanswered.map((u) => u.id)).toEqual(Q.slice(2).map((q) => q.id));
    expect(doc.noi_dung).toContain('<<<BEGIN bmc>>>');
  });

  it('từ chối da-duyet, mã câu lạ, hash cũ (409), bot không phải bot BMC', async () => {
    const c = (await run('bmc_ghi', { bot: 'business-model', ten: 'X' }, kit)) as { hash: string };
    await expect((async () => run('bmc_ghi', { bot: 'business-model', hash: c.hash, trang_thai: 'da-duyet' }, kit))()).rejects.toThrow(/schema/);
    expect(await run('bmc_ghi', { bot: 'business-model', hash: c.hash, phong_van: { zz9: 'x' } }, kit)).toContain('Mã câu hỏi không có');
    expect(await run('bmc_ghi', { bot: 'khac', hash: c.hash, ten: 'Y' }, kit)).toContain('không phải bot dựng BMC');
    expect(await run('bmc_ghi', { bot: 'business-model', ten: 'Y' }, kit)).toContain('lấy hash');
    await run('bmc_ghi', { bot: 'business-model', hash: c.hash, ten: 'Mới' }, kit);
    expect(await run('bmc_ghi', { bot: 'business-model', hash: c.hash, ten: 'Cũ' }, kit)).toContain('Hash lệch');
  });
});

describe('renderView', () => {
  it('có mục Phỏng vấn khi có câu trả lời, theo thứ tự câu hỏi', () => {
    const v = renderView('bmc', rec({ cs1: 'B2B', gt1: 'Tên' }), 'nhap');
    expect(v).toContain('## Phỏng vấn');
    expect(v.indexOf(Q[0]!.vi)).toBeLessThan(v.indexOf(Q[2]!.vi));
    expect(v).toContain('B2B');
    expect(renderView('bmc', rec(), 'nhap')).not.toContain('## Phỏng vấn');
  });
});
