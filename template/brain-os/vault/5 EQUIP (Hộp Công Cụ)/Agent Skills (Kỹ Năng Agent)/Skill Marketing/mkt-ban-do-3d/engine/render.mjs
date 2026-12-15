// node render.mjs <url ban-do.html> <thư mục khung> <từ khung> <tới khung>
// 30 khung/giây · bỏ qua khung đã có (chạy lại được) · ô ảnh vệ tinh tải lỗi thì tải lại rồi vẽ lại khung đó
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [url, out, from, to] = [process.argv[2], process.argv[3], +process.argv[4], +process.argv[5]];
const WIN = process.platform === 'win32';
const CHROME = process.env.CHROME || (WIN ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
  args: [WIN ? '--use-angle=d3d11' : '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1920,1080'] });
const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
let fails = 0;
p.on('pageerror', e => console.log('PAGEERROR', e.message));
p.on('console', m => { if (/MAPERR/.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)); });
p.on('requestfailed', r => { if (/arcgisonline|openfreemap/.test(r.url())) fails++; });
await p.goto(url, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => document.title === 'READY', { timeout: 120000 });
const t0 = Date.now(); let done = 0, retry = 0;
for (let f = from; f < to; f++) {
  const fn = `${out}/f${String(f).padStart(5, '0')}.jpg`;
  if (fs.existsSync(fn)) continue;
  for (let k = 0; k < 4; k++) {
    const before = fails;
    await p.evaluate(t => renderAt(t), f / 30);
    if (fails === before) break;
    retry++; await p.evaluate(() => reloadTiles());
  }
  await p.screenshot({ path: fn + '.tmp', type: 'jpeg', quality: 92 }); fs.renameSync(fn + '.tmp', fn);
  if (++done % 100 === 0) console.log(`[${from}-${to}] ${done} khung · ${((Date.now() - t0) / done).toFixed(0)} ms/khung · tải lại ${retry}`);
}
console.log(`XONG [${from}-${to}] ${done} khung · ${((Date.now() - t0) / 1000).toFixed(0)} s · tải lại ${retry}`);
await b.close();
