import { chromium } from '/Users/TEN-MAY-CUA-BAN/Github/freedom_os/node_modules/playwright/index.mjs';
import fs from 'fs';
const out = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await p.goto('https://www.amboras.com/', { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(3000);
// dismiss cookie banners if any
for (const t of ['Accept all','Accept','Reject all','Got it']) { const btn = p.getByRole('button', { name: t }); if (await btn.count()) { await btn.first().click().catch(()=>{}); } }
await p.screenshot({ path: `${out}/01-hero.png` });
const logo = await p.$('header a[href="https://www.amboras.com/"], header a[href="/"]');
if (logo) { await logo.screenshot({ path: `${out}/logo-header.png` }); fs.writeFileSync(`${out}/logo-header.html`, await logo.evaluate(e=>e.outerHTML)); }
const arts = await p.$$('article');
let i = 0;
for (const a of arts) {
  const h = await a.$eval('h3', e=>e.textContent).catch(()=>null);
  if (!h) continue;
  await a.scrollIntoViewIfNeeded(); await p.waitForTimeout(2500);
  i++; const name = `${String(i+1).padStart(2,'0')}-${h.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'')}.png`;
  await a.screenshot({ path: `${out}/${name}` }); console.log(name);
}
await p.goto('https://www.amboras.com/pricing', { waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
await p.screenshot({ path: `${out}/20-pricing.png` });
await b.close();
