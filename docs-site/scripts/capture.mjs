#!/usr/bin/env node
// Chụp ảnh màn hình AIOS cho tài liệu, hai ngôn ngữ (vi, en), kèm toạ độ chú thích.
//
//   node scripts/capture.mjs                 # chụp mọi ảnh trong shots/*.json
//   node scripts/capture.mjs --only spa-pos  # chỉ các id bắt đầu bằng chuỗi này
//   node scripts/capture.mjs --file spa-ban-hang.json --lang vi
//
// Cần AIOS đang chạy (`npm run dev` ở gốc repo, web :5273). Ghi:
//   static/img/shots/<lang>/<id>.jpg   ảnh
//   src/data/shots.generated.json      kích thước + ô chú thích (component <Shot> đọc)
//
// An toàn dữ liệu:
//   - Mọi JSON từ /api/* được ẩn danh trước khi tới trang: tên người, SĐT, email, địa chỉ, số tài khoản… đổi sang
//     giá trị giả cố định (cùng người → cùng tên giả ở mọi màn). Tiền, mã đơn, dịch vụ giữ nguyên.
//   - Chặn mọi request không phải GET tới /api (trừ `allowPost` trong manifest) và mọi request ra ngoài localhost,
//     nên chụp ảnh không bao giờ ghi gì vào dữ liệu thật.
//
// Định dạng manifest shots/<nhóm>.json: mảng các mục
// {
//   "id": "spa-customers-list",               // tên file ảnh, duy nhất
//   "route": "/spa/customers",                // đường dẫn trong app
//   "title": {"vi": "...", "en": "..."},      // alt ảnh
//   "caption": {"vi": "...", "en": "..."},    // tuỳ chọn, dòng dưới ảnh
//   "viewport": [1440, 900],                  // tuỳ chọn
//   "fullPage": false,                        // tuỳ chọn
//   "waitFor": "<locator>",                   // tuỳ chọn: chờ phần tử này hiện ra trước khi chụp
//   "steps": [                                // tuỳ chọn: thao tác trước khi chụp
//     {"click": "<locator>"}, {"fill": ["<locator>", "chữ"]}, {"press": "Escape"},
//     {"hover": "<locator>"}, {"wait": 500}, {"scroll": "<locator>"}, {"goto": "/spa/..."}
//   ],
//   "clip": "<locator>",                      // tuỳ chọn: chỉ chụp vùng phần tử này
//   "allowPost": ["/api/spa/xxx"],            // tuỳ chọn: POST chỉ-đọc được phép đi qua
//   "blur": ["<locator>", …],                 // tuỳ chọn: làm mờ các phần tử này (nội dung chat, danh bạ, khoá API…)
//   "annotations": [
//     {"target": "<locator>", "label": {"vi": "...", "en": "..."}, "pad": 4, "nth": 0}
//   ]
// }
// Lưu ý: app cuộn bên trong khung riêng, nên `fullPage` và `clip` dưới mép màn không chụp được phần dưới. Cần thấy
// phần dưới thì đặt `viewport` cao hơn (vd [1440, 1900]).
// <locator> là selector Playwright (CSS, `text=…`, `role=button[name="…"]`, `:has-text()`…) hoặc
// {"vi": "...", "en": "..."} khi chữ trên giao diện khác nhau giữa hai ngôn ngữ.
// Annotation không tìm thấy phần tử thì báo lỗi rõ và bỏ qua ô đó (không làm hỏng cả ảnh).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {chromium} from 'playwright';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE = process.env.DOCS_APP_URL ?? 'http://localhost:5273';
const args = process.argv.slice(2);
const arg = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = arg('--only');
const fileOnly = arg('--file');
const langs = arg('--lang') ? [arg('--lang')] : ['vi', 'en'];
const SCALE = Number(arg('--scale') ?? 1.5);

// ---------- Ẩn danh ----------
const FAMILY = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý'];
const MIDDLE = ['Thị', 'Văn', 'Minh', 'Ngọc', 'Thu', 'Gia', 'Hoài', 'Khánh', 'Thanh', 'Bảo', 'Quỳnh', 'Đức'];
const GIVEN = ['An', 'Bình', 'Chi', 'Dung', 'Giang', 'Hà', 'Hạnh', 'Hương', 'Lan', 'Linh', 'Mai', 'My', 'Nga', 'Nhi', 'Phương', 'Quân', 'Tâm', 'Thảo', 'Trang', 'Tú', 'Uyên', 'Vy', 'Yến', 'Khoa', 'Long', 'Nam', 'Sơn', 'Tuấn'];
const h = (s) => crypto.createHash('sha1').update(String(s)).digest();
const nameMap = new Map();
function fakeName(real) {
  if (!real || typeof real !== 'string') return real;
  if (nameMap.has(real)) return nameMap.get(real);
  const d = h(real);
  const prefix = /^(Chị|Anh|Cô|Chú|Bà|Ông|Em)\s/i.exec(real)?.[0] ?? '';
  const fake = `${prefix}${FAMILY[d[0] % FAMILY.length]} ${MIDDLE[d[1] % MIDDLE.length]} ${GIVEN[d[2] % GIVEN.length]}`;
  nameMap.set(real, fake);
  return fake;
}
const fakePhone = (real) => {
  const d = h(real);
  return '09' + Array.from(d.subarray(0, 8), (b) => b % 10).join('');
};
const fakeEmail = (real) => `user${h(real).readUInt16BE(0) % 900 + 100}@example.com`;

const NAME_KEY = /(^|_)(full_name|customer_name|staff_name|nickname|bank_holder|contact_name|referrer_name|technician_name|consultant_name|cashier_name|creator_name|owner_name)$|^(owner|contact|tech|consultant|cashier|created_by|creator|doctor|seller|receiver|payer|staff|customer)_?(staff_)?name$/i;
const PHONE_KEY = /(^|_)phone\d?$|^tel$|^mobile$/i;
const EMAIL_KEY = /(^|_)email$/i;
const WIPE_KEY = /(^|_)(address|ward|district|id_number|id_issued_by|tax_code|bank_account|facebook|zalo_id|avatar_url)$/i;
const PHONE_IN_TEXT = /(?<!\d)(\+?84|0)\d{8,11}(?!\d)/g;
const EMAIL_IN_TEXT = /[\w.+-]+@[\w-]+\.[\w.]+/g;
// Tên người nằm trong ngoặc kép ở ghi chú tự do (vd ghi chú di trú `NV thực hiện cũ: "Tên"`): 1–4 từ viết hoa.
const QUOTED_NAME = /(["“])(\p{Lu}[\p{L}]*(?:\s+\p{Lu}[\p{L}]*){0,3})(["”])/gu;

// Hai lượt: lượt 1 thu tên thật từ các trường tên, lượt 2 thay ở mọi chuỗi (ghi chú, nhật ký, tiêu đề…).
function collect(v, key = '') {
  if (Array.isArray(v)) return v.forEach((x) => collect(x, key));
  if (v && typeof v === 'object') return Object.entries(v).forEach(([k, x]) => collect(x, k));
  if (typeof v === 'string' && v.trim().length > 1 && NAME_KEY.test(key)) fakeName(v);
}
function scrubText(s) {
  let out = s;
  for (const [real, fake] of [...nameMap.entries()].sort((a, b) => b[0].length - a[0].length)) {
    if (real.length > 2 && out.includes(real)) out = out.split(real).join(fake);
  }
  return out.replace(QUOTED_NAME, (_m, a, n, b) => `${a}${fakeName(n)}${b}`).replace(PHONE_IN_TEXT, (m) => fakePhone(m)).replace(EMAIL_IN_TEXT, (m) => fakeEmail(m));
}
function scrub(v, key = '') {
  if (Array.isArray(v)) return v.map((x) => scrub(x, key));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x, k)]));
  if (typeof v !== 'string' || !v) return v;
  if (NAME_KEY.test(key)) return fakeName(v);
  if (PHONE_KEY.test(key)) return fakePhone(v);
  if (EMAIL_KEY.test(key)) return fakeEmail(v);
  if (WIPE_KEY.test(key)) return key.endsWith('address') ? '12 Đường Mẫu, Quận 1, TP.HCM' : null;
  return scrubText(v);
}
async function primeNames() {
  // Nạp trước danh sách khách + nhân viên để tên xuất hiện trong chuỗi tự do cũng được thay ngay từ màn đầu tiên.
  for (const p of ['/api/spa/customers?limit=1000', '/api/spa/staff']) {
    try {
      const r = await fetch(BASE + p);
      if (r.ok) collect(await r.json());
    } catch {}
  }
}

// ---------- Chụp ----------
const pick = (v, lang) => (v && typeof v === 'object' && !Array.isArray(v) ? v[lang] ?? v.vi : v);

async function capture(browser, shot, lang) {
  const [vw, vh] = shot.viewport ?? [1440, 900];
  const ctx = await browser.newContext({viewport: {width: vw, height: vh}, deviceScaleFactor: SCALE, locale: lang === 'vi' ? 'vi-VN' : 'en-US', timezoneId: 'Asia/Ho_Chi_Minh'});
  await ctx.addInitScript((l) => {
    localStorage.setItem('aios.locale', l);
    localStorage.setItem('aios.theme.mode', 'light');
  }, lang);
  const allowPost = shot.allowPost ?? [];
  await ctx.route('**/*', (route) => handle(route).catch(() => {}));
  // Trang đóng khi request còn dở thì bỏ qua (không làm sập cả lượt chụp).
  async function handle(route) {
    const req = route.request();
    const url = new URL(req.url());
    if (!['localhost', '127.0.0.1'].includes(url.hostname) && !/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return route.abort();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method()) && !allowPost.some((p) => url.pathname.startsWith(p))) {
      return route.fulfill({status: 200, contentType: 'application/json', body: '{}'});
    }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname.includes('/stream') || req.headers().accept?.includes('text/event-stream')) return route.abort();
    const res = await route.fetch();
    const type = res.headers()['content-type'] ?? '';
    if (!type.includes('json')) return route.fulfill({response: res});
    let body;
    try {
      const json = await res.json();
      // Chỉ gom tên NGƯỜI từ dữ liệu spa (khách, nhân viên). Gom ở module khác sẽ bắt cả tên bot/module
      // ("Video Studio"…) rồi thay bừa trong mọi chuỗi.
      if (url.pathname.startsWith('/api/spa/')) collect(json);
      body = JSON.stringify(scrub(json));
    } catch {
      return route.fulfill({response: res});
    }
    return route.fulfill({response: res, body, headers: {...res.headers(), 'content-length': String(Buffer.byteLength(body))}});
  }
  const page = await ctx.newPage();
  const loc = (sel) => page.locator(pick(sel, lang));
  const problems = [];
  try {
    await page.goto(BASE + shot.route, {waitUntil: 'networkidle', timeout: 30000});
    // Ẩn nút nổi Jarvis + toast để ảnh gọn; tắt animation để ảnh ổn định.
    await page.addStyleTag({content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important} [data-sonner-toaster],.fixed.right-4.bottom-4.rounded-full{display:none!important}'});
    if (shot.waitFor) await loc(shot.waitFor).first().waitFor({timeout: 15000});
    for (const s of shot.steps ?? []) {
      if (s.click) await loc(s.click).first().click({timeout: 10000});
      else if (s.fill) await loc(s.fill[0]).first().fill(pick(s.fill[1], lang));
      else if (s.press) await page.keyboard.press(s.press);
      else if (s.hover) await loc(s.hover).first().hover();
      else if (s.scroll) await loc(s.scroll).first().scrollIntoViewIfNeeded();
      else if (s.goto) await page.goto(BASE + s.goto, {waitUntil: 'networkidle'});
      if (s.wait) await page.waitForTimeout(s.wait);
      else await page.waitForLoadState('networkidle').catch(() => {});
    }
    await page.evaluate(() => document.fonts?.ready);
    await page.waitForTimeout(400);

    // Lời chào ở Bản đồ OS ghi cứng tên chủ máy ("Welcome back, Tony"): bỏ phần tên.
    await page.evaluate(() => document.querySelectorAll('h1').forEach((h) => { h.textContent = h.textContent.replace(/(Welcome back|Chào mừng trở lại), Tony$/, '$1'); }));
    // Luôn làm mờ tên chủ máy ở đầu sidebar (không đi qua API nên bộ ẩn danh không đổi được).
    await page.locator('[data-sidebar="header"] .text-muted-foreground').evaluateAll((els) => els.forEach((el) => el.style.setProperty('filter', 'blur(7px)', 'important')));
    // Làm mờ phần nhạy cảm mà bộ ẩn danh JSON không bắt được (tin nhắn, danh bạ Zalo, token…).
    for (const b of shot.blur ?? []) {
      const n = await loc(b).evaluateAll((els) => {
        for (const el of els) el.style.setProperty('filter', 'blur(7px)', 'important');
        return els.length;
      });
      if (!n) problems.push(`  ! [${lang}] ${shot.id}: blur không khớp phần tử nào ${JSON.stringify(pick(b, lang))}`);
    }
    let origin = {x: 0, y: 0};
    let clipBox = null;
    if (shot.clip) {
      const b = await loc(shot.clip).first().boundingBox();
      if (b) {
        clipBox = {x: Math.max(0, b.x - 8), y: Math.max(0, b.y - 8), width: b.width + 16, height: b.height + 16};
        origin = {x: clipBox.x, y: clipBox.y};
      }
    }
    const scrollY = shot.fullPage ? await page.evaluate(() => window.scrollY) : 0;
    const boxes = [];
    let n = 0;
    for (const a of shot.annotations ?? []) {
      n += 1;
      const el = loc(a.target).nth(a.nth ?? 0);
      const b = await el.boundingBox({timeout: 3000}).catch(() => null);
      if (!b) {
        problems.push(`  ✗ [${lang}] ${shot.id} #${n}: không thấy ${JSON.stringify(pick(a.target, lang))}`);
        continue;
      }
      const pad = a.pad ?? 4;
      boxes.push({n, x: Math.round(b.x - origin.x - pad), y: Math.round(b.y + scrollY - origin.y - pad), w: Math.round(b.width + pad * 2), h: Math.round(b.height + pad * 2), label: pick(a.label, lang)});
    }
    const out = path.join(ROOT, 'static/img/shots', lang, `${shot.id}.jpg`);
    fs.mkdirSync(path.dirname(out), {recursive: true});
    await page.screenshot({path: out, type: 'jpeg', quality: 82, fullPage: !!shot.fullPage, clip: clipBox ?? undefined});
    const dims = clipBox ? {w: Math.round(clipBox.width), h: Math.round(clipBox.height)} : shot.fullPage ? await page.evaluate(() => ({w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight})) : {w: vw, h: vh};
    return {data: {...dims, title: pick(shot.title, lang), caption: pick(shot.caption, lang), boxes}, problems};
  } catch (e) {
    problems.push(`  ✗ [${lang}] ${shot.id}: ${String(e.message ?? e).split('\n')[0]}`);
    return {data: null, problems};
  } finally {
    await ctx.unrouteAll({behavior: 'ignoreErrors'}).catch(() => {});
    await ctx.close();
  }
}

// Đọc mọi manifest (để biết id nào còn hiệu lực khi gộp), rồi mới lọc theo --file / --only.
const files = fs.readdirSync(path.join(ROOT, 'shots')).filter((f) => f.endsWith('.json'));
const allShots = files.flatMap((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'shots', f), 'utf8')).map((s) => ({...s, _file: f})));
const ids = new Set();
for (const s of allShots) {
  if (ids.has(s.id)) throw new Error(`Trùng id ảnh: ${s.id} (${s._file})`);
  ids.add(s.id);
}
const todo = allShots.filter((s) => (!fileOnly || s._file === fileOnly) && (!only || s.id.startsWith(only)));
if (!todo.length) {
  console.error('Không có ảnh nào khớp.');
  process.exit(1);
}
try {
  await fetch(BASE);
} catch {
  console.error(`Không mở được ${BASE}. Chạy \`npm run dev\` ở gốc repo trước.`);
  process.exit(1);
}
await primeNames();

const dbFile = path.join(ROOT, 'src/data/shots.generated.json');
const META = path.join(ROOT, 'shots/.meta');
const browser = await chromium.launch();
const allProblems = [];
let ok = 0;
for (const shot of todo) {
  for (const lang of langs) {
    const {data, problems} = await capture(browser, shot, lang);
    allProblems.push(...problems);
    if (data) {
      // Mỗi ảnh một file meta riêng (an toàn khi nhiều lệnh chụp chạy song song), gộp lại ở cuối.
      const meta = path.join(META, lang, `${shot.id}.json`);
      fs.mkdirSync(path.dirname(meta), {recursive: true});
      fs.writeFileSync(meta, JSON.stringify(data) + '\n');
      ok += 1;
      console.log(`✓ [${lang}] ${shot.id} (${data.boxes.length}/${shot.annotations?.length ?? 0} chú thích)`);
    }
  }
}
await browser.close();
// Gộp mọi meta (kể cả của lần chụp trước / lệnh khác) thành một file cho <Shot>; bỏ ảnh không còn trong manifest.
const db = {};
for (const lang of fs.existsSync(META) ? fs.readdirSync(META) : []) {
  for (const f of fs.readdirSync(path.join(META, lang))) {
    const id = f.replace(/\.json$/, '');
    if (!ids.has(id)) continue;
    (db[id] ??= {})[lang] = JSON.parse(fs.readFileSync(path.join(META, lang, f), 'utf8'));
  }
}
fs.writeFileSync(dbFile, JSON.stringify(Object.fromEntries(Object.keys(db).sort().map((k) => [k, db[k]])), null, 1) + '\n');
if (allProblems.length) {
  console.log('\nVấn đề:\n' + allProblems.join('\n'));
}
console.log(`\nXong ${ok}/${todo.length * langs.length} ảnh.`);
process.exit(allProblems.length ? 2 : 0);
