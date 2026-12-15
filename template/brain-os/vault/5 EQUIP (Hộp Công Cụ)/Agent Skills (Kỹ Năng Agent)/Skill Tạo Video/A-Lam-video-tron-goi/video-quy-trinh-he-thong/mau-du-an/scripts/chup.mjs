import { chromium } from 'playwright';
const out = process.argv[2];
const pages = JSON.parse(process.argv[3]);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5, colorScheme: 'dark', recordVideo: undefined });
const p = await ctx.newPage();
for (const [name, url, wait] of pages) {
  await p.goto('http://localhost:3151' + url, { waitUntil: 'networkidle', timeout: 45000 }).catch(e => console.log('goto', name, e.message));
  await p.waitForTimeout(wait || 3500);
  await p.screenshot({ path: `${out}/${name}.png` });
  await p.screenshot({ path: `${out}/${name}-full.png`, fullPage: true }).catch(()=>{});
  console.log('ok', name, p.url());
}
await b.close();
