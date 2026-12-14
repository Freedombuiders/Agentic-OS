// Ngách nghiên cứu dùng chung cho nhiều brand, cảnh báo đụng hàng, sản phẩm theo brand, thị trường của kênh.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { kaneIdeaCreateSchema, marketingBrandSchema, nicheInputSchema } from '@aios/shared';
import { makeKit, type Kit } from '../brain/testkit.js';
import { saveBrand, saveCatalog, workspace } from '../marketing/workspace/store.js';
import { createIdeaChecked, listIdeas } from '../kane/store.js';
import { getDreamService } from '../dream/service.js';
import { productsDir, readProduct, setProductKey } from '../products/brain.js';
import { saveProfile, getProfile } from '../channels/profiles.js';
import { brandTargets } from '../publish/service.js';
import { TOOLS } from '../mcp/tools.js';
import { checkIdeaUse, createNiche, deleteNiche, listNiches, setChannelNiche } from './service.js';

let kit: Kit;
const brand = (id: string, name: string, nicheIds: string[] = [], channelIds: string[] = []) => marketingBrandSchema.parse({ id, name, status: 'active', nicheIds, channelIds });
const run = (name: string, args: Record<string, unknown>) => {
  const t = TOOLS.find((x) => x.name === name)!;
  return t.run(kit.ctx, t.schema.parse(args) as never) as any;
};
const idea = (o: Record<string, unknown>) => kaneIdeaCreateSchema.parse({ title: 'Ý tưởng', ...o });

beforeEach(async () => {
  kit = makeKit();
  const db = kit.ctx.db;
  await db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url) VALUES ('youtube:ai1','youtube','@ai1','Kênh AI','https://y/ai1'), ('youtube:fa1','youtube','@fa1','Kênh Thời trang','https://y/fa1')").run();
  const now = Date.now();
  const v = db.prepare('INSERT INTO dream_videos (id, channel_id, title, url, posted_at, views, captured_at, ratio) VALUES (?,?,?,?,?,?,?,?)');
  await v.run('youtube:v1', 'youtube:ai1', 'AI làm thay nhân viên', 'https://y/v1', now - 86_400_000, 90_000, now, 9);
  await v.run('youtube:v2', 'youtube:fa1', 'Phối polo trắng', 'https://y/v2', now - 86_400_000, 50_000, now, 5);
  await db.prepare("INSERT INTO mkt_channels (id, platform, name, external_id, social_account_id, can_publish, status) VALUES ('facebook:vn','facebook','Page VN','vn','11',1,'active'), ('instagram:us','instagram','IG US','us','12',1,'active')").run();
});
afterEach(async () => await kit.cleanup());

async function setupAi() {
  const ai = await createNiche(kit.ctx, nicheInputSchema.parse({ name: 'AI cho doanh nghiệp', owner: 'Tony' }));
  await setChannelNiche(kit.ctx, 'youtube:ai1', ai.id);
  await saveCatalog(kit.ctx, 'chinh', null, { version: 1, brands: [brand('dien-gia-a', 'Diễn giả A', [ai.id]), brand('dien-gia-b', 'Diễn giả B', [ai.id])], personas: [] });
  return ai;
}

describe('ngách', () => {
  it('tạo, đếm kênh/video, liệt kê brand theo dõi; không xoá khi còn brand theo dõi', async () => {
    const ai = await setupAi();
    expect(ai.id).toBe('ai-cho-doanh-nghiep');
    const [n] = await listNiches(kit.ctx);
    expect(n).toMatchObject({ id: ai.id, channelCount: 1, videoCount: 1, spacingDays: 7, owner: 'Tony' });
    expect(n!.brands.map((b) => b.id)).toEqual(['dien-gia-a', 'dien-gia-b']);
    await expect((async () => await deleteNiche(kit.ctx, ai.id))()).rejects.toThrow(/Diễn giả A, Diễn giả B/);
    await saveCatalog(kit.ctx, 'chinh', (await workspace(kit.ctx)).hash, { version: 1, brands: [], personas: [] });
    await deleteNiche(kit.ctx, ai.id);
    expect(await kit.ctx.db.prepare("SELECT niche_id FROM dream_channels WHERE id = 'youtube:ai1'").get()).toEqual({ niche_id: null });
  });

  it('brand chỉ gán được ngách đã có', async () => {
    await saveCatalog(kit.ctx, 'chinh', null, { version: 1, brands: [], personas: [] });
    await expect((async () => await saveBrand(kit.ctx, 'chinh', (await workspace(kit.ctx)).hash, brand('x', 'X', ['khong-co']), true))()).rejects.toThrow(/Không có ngách khong-co/);
  });

  it('lọc video Dream theo ngách', async () => {
    const ai = await setupAi();
    const svc = getDreamService(kit.ctx);
    expect((await svc.searchVideos({ nicheId: ai.id })).map((v) => v.id)).toEqual(['youtube:v1']);
    expect((await svc.searchVideos({ nicheId: 'none' })).map((v) => v.id)).toEqual(['youtube:v2']);
    expect((await svc.searchVideos({ nicheIds: [ai.id, 'khac'] })).map((v) => v.id)).toEqual(['youtube:v1']);
    expect((await svc.patchChannel('youtube:fa1', { nicheId: ai.id })).nicheId).toBe(ai.id);
  });
});

describe('hai brand cùng ngách lấy một video gốc', () => {
  it('cùng góc trong khoảng giãn cách: từ chối; khác góc: cho kèm cảnh báo; ý tưởng hiện brand kia', async () => {
    await setupAi();
    const a = await createIdeaChecked(kit.ctx, idea({ videoId: 'youtube:v1', brandId: 'dien-gia-a', angle: 'money' }));
    expect(a.warning).toBeNull();
    await expect((async () => await createIdeaChecked(kit.ctx, idea({ videoId: 'youtube:v1', brandId: 'dien-gia-b', angle: 'money' })))()).rejects.toThrow(/cùng góc "money"/);
    const b = await createIdeaChecked(kit.ctx, idea({ videoId: 'youtube:v1', brandId: 'dien-gia-b', angle: 'time' }));
    expect(b.warning).toMatch(/Diễn giả A/);
    const ideasB = await listIdeas(kit.ctx, { brandId: 'dien-gia-b' });
    expect(ideasB[0]!.alsoUsedBy).toEqual([expect.objectContaining({ brandId: 'dien-gia-a', angle: 'money', conflict: true, daysAgo: 0 })]);
    // brand A bổ sung ý tưởng của chính mình: không bị chặn bởi brand B
    expect((await createIdeaChecked(kit.ctx, idea({ videoId: 'youtube:v1', brandId: 'dien-gia-a', angle: 'time' }))).idea.id).toBe(a.idea.id);
  });

  it('quá khoảng giãn cách thì không còn xung đột', async () => {
    await setupAi();
    const a = await createIdeaChecked(kit.ctx, idea({ videoId: 'youtube:v1', brandId: 'dien-gia-a', angle: 'money' }));
    await kit.ctx.db.prepare('UPDATE dream_ideas SET created_at = ? WHERE id = ?').run(Date.now() - 10 * 86_400_000, a.idea.id);
    const r = await checkIdeaUse(kit.ctx, { videoId: 'youtube:v1', brandId: 'dien-gia-b', angle: 'money' });
    expect(r.warning).toBeNull();
    expect(r.others[0]).toMatchObject({ conflict: false, daysAgo: 10 });
  });
});

describe('MCP theo brand', () => {
  it('dream_outliers {brandId} chỉ trả video trong ngách của brand, kèm brand khác đã dùng', async () => {
    await setupAi();
    await createIdeaChecked(kit.ctx, idea({ videoId: 'youtube:v1', brandId: 'dien-gia-a', angle: 'money' }));
    const r = await run('dream_outliers', { brandId: 'dien-gia-b' });
    expect(r.videos.map((v: any) => v.id)).toEqual(['youtube:v1']);
    expect(r.videos[0].usedBy[0]).toMatchObject({ brandId: 'dien-gia-a', conflict: true });
    await saveBrand(kit.ctx, 'chinh', (await workspace(kit.ctx)).hash, brand('moi', 'Mới'), true);
    expect(await run('dream_outliers', { brandId: 'moi' })).toMatchObject({ videos: [], note: expect.stringMatching(/chưa theo dõi ngách/) });
  });

  it('brand_products: sản phẩm gắn brand, tiền tệ, link cửa hàng; gắn brand bằng setProductKey', async () => {
    await saveCatalog(kit.ctx, 'chinh', null, { version: 1, brands: [brand('ao-x', 'Áo X')], personas: [] });
    const dir = path.join(productsDir(kit.ctx), 'polo-trang');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.md'), [
      '---', 'ten: Polo trắng', 'loai: hang-hoa', 'trang_thai: dang-ban # bán', 'tien_te: usd', 'gia: "$24.99"',
      'cua_hang:', '  amazon: https://www.amazon.com/dp/B0X', '  shopify: https://aox.com/products/polo', '  shopee: shopee.vn/x', '---', '## Điểm bán', 'Không nhăn.',
    ].join('\n'));
    expect((await run('brand_products', { brandId: 'ao-x' })).products).toEqual([]);
    const p = setProductKey(kit.ctx, 'polo-trang', 'brand', 'ao-x');
    expect(p).toMatchObject({ brandId: 'ao-x', tienTe: 'USD', gia: 24.99 });
    expect(p.cuaHang).toEqual([{ ten: 'amazon', url: 'https://www.amazon.com/dp/B0X' }, { ten: 'shopify', url: 'https://aox.com/products/polo' }]);
    expect(p.warnings.join(' ')).toMatch(/shopee/);
    expect(fs.readFileSync(path.join(dir, 'index.md'), 'utf8')).toMatch(/# bán/); // giữ chú thích
    const r = await run('brand_products', { brandId: 'ao-x' });
    expect(r.products[0]).toMatchObject({ slug: 'polo-trang', price: '24.99 USD', currency: 'USD' });
    expect(r.products[0].detail).toMatch(/Mua trên amazon: https:\/\/www.amazon.com\/dp\/B0X/);
    expect((await run('brands_list', {})).brands[0]).toMatchObject({ brandId: 'ao-x', products: 1 });
    expect(readProduct(kit.ctx, 'polo-trang')!.brandId).toBe('ao-x');
  });

  it('brand_targets trả thị trường và ngôn ngữ của từng kênh', async () => {
    await saveCatalog(kit.ctx, 'chinh', null, { version: 1, brands: [brand('ao-x', 'Áo X', [], ['facebook:vn', 'instagram:us'])], personas: [] });
    await saveProfile(kit.ctx, 'instagram:us', { ...(await getProfile(kit.ctx, 'instagram:us')).profile, market: 'US', language: 'en' });
    expect((await brandTargets(kit.ctx, 'ao-x')).targets.map((t) => [t.channelId, t.market, t.language])).toEqual([['facebook:vn', 'VN', 'vi'], ['instagram:us', 'US', 'en']]);
  });
});
