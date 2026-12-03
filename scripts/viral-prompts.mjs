#!/usr/bin/env node
// Nhập 393 "ULTRA MASTER PROMPT" video viral (mục "Prompt Video Shot" của bộ mã Kho Chatbot) vào data/viral-prompts/
// (gitignore: nội dung mua, chỉ dùng nội bộ). Video Studio › Viral Shorts đọc ở đây (apps/server/src/studio/viral.ts).
//
//   npm run viral:prompts                       # đọc ~/Downloads/KhoChatbot-source
//   npm run viral:prompts -- /đường/dẫn/KhoChatbot-source
//
// Ra:
//   data/viral-prompts/catalog.json      danh mục (mã, tên, chủ đề, model video gốc, dòng đầu prompt…)
//   data/viral-prompts/prompts/<id>.md   nguyên văn master prompt (tiếng Anh)
//   data/viral-prompts/covers/<id>.*     ảnh bìa 800×450 của cửa hàng
// Chạy lại an toàn: giữ nguyên mã VP đã cấp cho từng sản phẩm, mẫu mới nối vào cuối.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(process.argv[2] || path.join(os.homedir(), 'Downloads', 'KhoChatbot-source'));
const OUT = path.resolve(process.env.AIOS_VIRAL_PROMPTS_DIR || path.join(ROOT, 'data', 'viral-prompts'));
const CATEGORY = 'cat-prompt-video-shot';

/** Chủ đề của cửa hàng (topics.slug) → nhóm trong AIOS (StudioCategory "viral-…"). "Trọn bộ" là combo, bỏ. */
const TOPICS = {
  'dong-vat-thu-cung': 'animals', 'nghe-thuat-hoat-hinh': 'art', 'asmr-thoa-man': 'asmr', 'hai-huoc-giai-tri': 'comedy',
  'diy-thu-cong': 'diy', 'cam-xuc-truyen-cam-hung': 'emotion', 'gia-tuong-khoa-hoc-vien-tuong': 'fantasy', 'am-thuc-nau-an': 'food',
  'tong-hop': 'mixed', 'lich-su-hoai-niem': 'history', 'tre-em-gia-dinh': 'family', 'thien-nhien-hoang-da': 'nature', 'the-thao-hanh-dong': 'sports',
};
const ENGINES = [['seedance', /seedance/gi], ['kling', /kling/gi], ['veo', /\bveo\s?3?/gi], ['sora', /\bsora\b/gi], ['grok', /\bgrok\b/gi], ['hailuo', /hailuo/gi]];

function die(msg) {
  console.error(`viral-prompts: ${msg}`);
  process.exit(1);
}

const seedDir = path.join(SRC, 'database', 'seed');
const seedFile = fs.existsSync(seedDir) ? fs.readdirSync(seedDir).find((f) => f.includes(CATEGORY) && f.endsWith('.sql')) : null;
if (!seedFile) die(`không thấy database/seed/*${CATEGORY}*.sql trong ${SRC}. Truyền đường dẫn bộ mã Kho Chatbot làm tham số.`);

// Nạp file seed (chỉ INSERT … ON CONFLICT) vào SQLite tạm trong RAM.
const db = new Database(':memory:');
db.exec(`
  CREATE TABLE categories (id TEXT PRIMARY KEY, name, slug, description, product_type_id, sort_order, active, created, updated);
  CREATE TABLE topics (id TEXT PRIMARY KEY, name, slug, description, category_id, sort_order, active, created, updated);
  CREATE TABLE products (id TEXT PRIMARY KEY, title, description, category, type, format, price, original_price, image, demo_video_url, version,
    featured, published, created, updated, category_id, product_type_id, delivery_url, topic_id, recommended_ai, price_pending);
  CREATE TABLE product_deliveries (product_id TEXT PRIMARY KEY, content, content_type, created, updated);
`);
db.exec(fs.readFileSync(path.join(seedDir, seedFile), 'utf8'));

const rows = db.prepare(`
  SELECT p.id, p.title, p.image, p.created, p.updated, t.slug AS topic, d.content
  FROM products p JOIN product_deliveries d ON d.product_id = p.id LEFT JOIN topics t ON t.id = p.topic_id
  WHERE p.category_id = ? AND p.published = 1 ORDER BY p.created, p.id`).all(CATEGORY);
if (!rows.length) die('file seed không có prompt nào.');

// Ảnh bìa: products.image = "/api/images/<key>" → database/media/manifest.json → file trong database/media.
const mediaDir = path.join(SRC, 'database', 'media');
let manifest = [];
try {
  manifest = JSON.parse(fs.readFileSync(path.join(mediaDir, 'manifest.json'), 'utf8'));
} catch {
  console.warn('viral-prompts: không đọc được database/media/manifest.json, bỏ ảnh bìa.');
}
const mediaByKey = new Map(manifest.map((m) => [m.key, m.file]));

// Giữ mã cũ.
const catalogFile = path.join(OUT, 'catalog.json');
let old = [];
try {
  old = JSON.parse(fs.readFileSync(catalogFile, 'utf8')).templates ?? [];
} catch {
  /* lần đầu */
}
const oldByProduct = new Map(old.map((t) => [t.productId, t]));
let next = old.reduce((m, t) => Math.max(m, Number(String(t.code).replace(/\D/g, '')) || 0), 0);

fs.mkdirSync(path.join(OUT, 'prompts'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'covers'), { recursive: true });

const headlineOf = (s) => {
  for (const line of s.split('\n')) {
    const t = line.replace(/^[#=*\s>-]+|[=*\s]+$/g, '').trim();
    if (t.length >= 8 && !/^=+$/.test(t)) return t.slice(0, 200);
  }
  return '';
};
const engineOf = (s) => {
  let best = 'other';
  let n = 0;
  for (const [id, re] of ENGINES) {
    const c = (s.match(re) ?? []).length;
    if (c > n) [best, n] = [id, c];
  }
  return best;
};
/** Thời lượng hay gặp nhất trong prompt ("15-second", "30 seconds"); không thấy thì 15. */
const secondsOf = (s) => {
  const n = {};
  for (const m of s.matchAll(/\b(\d{1,2})[- ]?(?:second|sec)s?\b/gi)) {
    const v = Number(m[1]);
    if (v >= 5 && v <= 90) n[v] = (n[v] ?? 0) + 1;
  }
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return best ? Number(best[0]) : 15;
};
const aspectOf = (s) => ((s.match(/9\s*:\s*16/g) ?? []).length >= (s.match(/16\s*:\s*9/g) ?? []).length ? '9:16' : '16:9');

const templates = [];
let covers = 0;
let skipped = 0;
for (const r of rows) {
  // Vài mục chỉ là link tool (xoá watermark, "antidetect"…), không phải master prompt: bỏ.
  const raw = String(r.content).trim();
  if (raw.length < 1000 || /^https?:\/\//.test(raw)) {
    skipped++;
    continue;
  }
  const prev = oldByProduct.get(r.id);
  const num = prev ? Number(String(prev.code).replace(/\D/g, '')) : ++next;
  const id = `vp${String(num).padStart(3, '0')}`;
  const content = String(r.content).replace(/\r\n/g, '\n').trim();
  fs.writeFileSync(path.join(OUT, 'prompts', `${id}.md`), `${content}\n`);
  let cover = '';
  const key = /^\/api\/images\/([\w-]+)$/.exec(r.image ?? '')?.[1];
  const rel = key ? mediaByKey.get(key) : null;
  if (rel && fs.existsSync(path.join(mediaDir, rel))) {
    cover = `${id}${path.extname(rel).toLowerCase()}`;
    fs.copyFileSync(path.join(mediaDir, rel), path.join(OUT, 'covers', cover));
    covers++;
  }
  const u = content.toUpperCase();
  templates.push({
    id, code: `VP${num}`, productId: r.id, title: String(r.title).trim(), category: TOPICS[r.topic] ?? 'mixed',
    headline: headlineOf(content), engine: engineOf(content), aspect: aspectOf(content), seconds: Number(/(\d{1,2})\s*giây/i.exec(r.title)?.[1]) || secondsOf(content), chars: content.length,
    ideas: /\b(10|TEN)\s+(BRAND-NEW\s+|NEW\s+|VIRAL\s+|UNIQUE\s+)*(TOPIC|IDEA|CONCEPT)/.test(u), cover, updated: r.updated,
  });
}
templates.sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(catalogFile, `${JSON.stringify({ source: `Kho Chatbot · ${seedFile}`, importedAt: new Date().toISOString(), templates }, null, 2)}\n`);

// Xoá prompt/ảnh của mẫu không còn trong danh mục.
const keep = new Set(templates.flatMap((t) => [`${t.id}.md`, t.cover]));
for (const sub of ['prompts', 'covers']) {
  for (const f of fs.readdirSync(path.join(OUT, sub))) if (!keep.has(f)) fs.rmSync(path.join(OUT, sub, f));
}

const byCat = templates.reduce((m, t) => ({ ...m, [t.category]: (m[t.category] ?? 0) + 1 }), {});
const byEngine = templates.reduce((m, t) => ({ ...m, [t.engine]: (m[t.engine] ?? 0) + 1 }), {});
console.log(`viral-prompts: ${templates.length} mẫu (${covers} ảnh bìa, bỏ ${skipped} mục không phải prompt) → ${OUT}`);
console.log(`  nhóm: ${Object.entries(byCat).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`  model gốc: ${Object.entries(byEngine).map(([k, v]) => `${k} ${v}`).join(', ')}`);
