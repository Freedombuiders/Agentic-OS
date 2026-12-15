import { chromium } from 'playwright';
const out = process.argv[2];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5, colorScheme: 'dark' });
const p = await ctx.newPage();
await p.goto('http://localhost:3151/agents?layout=org', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(5000);
const box = await p.locator('main').first().boundingBox().catch(()=>null);
for (let i=0;i<3;i++){ await p.mouse.move(800,520); await p.mouse.wheel(0,-300); await p.waitForTimeout(400);} 
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/org-zoom.png` });
await b.close();
