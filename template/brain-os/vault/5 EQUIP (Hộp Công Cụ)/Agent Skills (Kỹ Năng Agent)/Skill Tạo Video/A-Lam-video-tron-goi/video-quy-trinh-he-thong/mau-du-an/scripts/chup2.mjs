import { chromium } from 'playwright';
const out = process.argv[2];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5, colorScheme: 'dark' });
const p = await ctx.newPage();
const go = async (u) => { await p.goto('http://localhost:3151' + u, { waitUntil: 'domcontentloaded', timeout: 45000 }); await p.waitForTimeout(5000); };
await go('/agents');
try { await p.getByText('Sơ đồ đội', { exact: false }).first().click(); await p.waitForTimeout(3500); } catch (e) { console.log('org', e.message); }
await p.screenshot({ path: `${out}/org.png` }); console.log('org', p.url());
await go('/kol/ASSET_ID?tab=content&post=ASSET_ID');
await p.screenshot({ path: `${out}/post-review.png` });
await go('/kol/ASSET_ID?tab=content&post=ASSET_ID');
await p.screenshot({ path: `${out}/post-tuat.png` });
await go('/kol/ASSET_ID?tab=content');
await p.screenshot({ path: `${out}/genie-content.png` });
await go('/kol/VOICE_ID?tab=content');
await p.screenshot({ path: `${out}/thang-content.png` });
await b.close();
