import { chromium } from 'playwright';
const out = process.argv[2];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5, colorScheme: 'dark' });
const p = await ctx.newPage();
const go = async (u) => { await p.goto('http://localhost:3151' + u, { waitUntil: 'domcontentloaded', timeout: 45000 }); await p.waitForTimeout(5000); };
await go('/agents');
try { await p.getByText('Sơ đồ đội', { exact: false }).first().click(); await p.waitForTimeout(3500); } catch (e) { console.log('org', e.message); }
await p.screenshot({ path: `${out}/org.png` }); console.log('org', p.url());
await go('/kol/c2d66cb3-05f3-405d-be64-6da1fb8dbaa2?tab=content&post=2f974851-d1f1-4a4d-aaa9-2b45b93c4a02');
await p.screenshot({ path: `${out}/post-review.png` });
await go('/kol/05e074f3-0431-47a4-9a0d-e81bc2fc7630?tab=content&post=66e98e10-9683-4565-a797-828c7488ad56');
await p.screenshot({ path: `${out}/post-tuat.png` });
await go('/kol/05e074f3-0431-47a4-9a0d-e81bc2fc7630?tab=content');
await p.screenshot({ path: `${out}/genie-content.png` });
await go('/kol/3c22a59c-7c7d-450b-9cd5-0d7de053dfba?tab=content');
await p.screenshot({ path: `${out}/thang-content.png` });
await b.close();
