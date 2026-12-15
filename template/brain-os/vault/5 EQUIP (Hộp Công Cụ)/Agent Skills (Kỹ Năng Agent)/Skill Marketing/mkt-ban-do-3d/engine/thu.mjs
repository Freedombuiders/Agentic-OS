// node thu.mjs <url ban-do.html> <thư mục ra> <giây> [giây…]  — chụp thử vài khung: t<giây>.jpg
// In dòng CANH = độ dài tuyến + km từng ga (sau khi làm mượt) — dùng để đặt khung máy quay theo km.
import puppeteer from 'puppeteer-core';
const [url, out, ...ts] = process.argv.slice(2);
const WIN = process.platform === 'win32';
const CHROME = process.env.CHROME || (WIN ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
  args: [WIN ? '--use-angle=d3d11' : '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1920,1080'] });
const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
p.on('pageerror', e => console.log('PAGEERROR', e.message));
p.on('console', m => { if (m.type() === 'error' || /MAPERR/.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)); });
await p.goto(url, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => document.title === 'READY', { timeout: 120000 });
console.log('CANH', JSON.stringify(await p.evaluate(() => window.CANH)));
for (const t of ts) {
  await p.evaluate(t => renderAt(t), +t);
  await p.screenshot({ path: `${out}/t${t}.jpg`, type: 'jpeg', quality: 85 });
  console.log('chụp', t);
}
await b.close();
