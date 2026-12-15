# Chụp ảnh + quay cuộn trang thật

Playwright có sẵn trong `/Users/tonyhoang/orca/AIOS-Lite/node_modules` (chỉ đọc, không sửa project đó); Chromium đã cài ở `~/Library/Caches/ms-playwright`. Chạy thử 03/12/2026 trên github.com: ảnh 2560x1600 + webm 1280x800 OK.

Lưu script này vào thư mục project (`tools/chup.cjs`):

```js
// node chup.cjs <url> <outPrefix> [scrollPx=1800] [seconds=6]
const { chromium } = require('playwright');
(async () => {
  const [url, out, scroll = '1800', secs = '6'] = process.argv.slice(2);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2,
    recordVideo: { dir: out + '_rec', size: { width: 1280, height: 800 } } });
  const p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
  await p.waitForTimeout(1500);
  await p.screenshot({ path: out + '.png' });
  const S = +scroll, T = +secs * 1000, step = 16;
  for (let t = 0; t < T; t += step) { await p.mouse.wheel(0, S * step / T); await p.waitForTimeout(step); }
  await p.waitForTimeout(500);
  const v = p.video(); await ctx.close(); await v.saveAs(out + '.webm'); await b.close();
})();
```

Chạy:
```bash
NODE_PATH=/Users/tonyhoang/orca/AIOS-Lite/node_modules timeout 120 node tools/chup.cjs https://github.com/<owner>/<repo> assets/web/m1 1500 5
# webm gồm cả lúc tải trang → lấy phần cuộn ở cuối, đổi sang mp4 30 fps cho HyperFrames
ffmpeg -v error -y -sseof -5.5 -i assets/web/m1.webm -r 30 -c:v libx264 -crf 18 -pix_fmt yuv420p assets/web/m1.mp4
```

Mẹo:
- Ảnh chụp 1 vùng (số sao, câu cần tô): `await p.locator('<selector>').screenshot({path})` hoặc `p.screenshot({clip:{x,y,width,height}})`.
- Tô chọn chữ thật trên trang trước khi chụp: `await p.evaluate(t => { const r=document.createRange(); const n=[...document.querySelectorAll('body *')].find(e=>e.childNodes.length===1&&e.textContent.includes(t)); r.selectNodeContents(n); getSelection().addRange(r); }, 'The ten rules')`.
- Nhiều trang: chạy song song (`&` + `wait`), mỗi lệnh bọc `timeout 120`.
- Trang chặn bot / cần đăng nhập: báo Hoàng, dùng trang khác (README GitHub, docs).
