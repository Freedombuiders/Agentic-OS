import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { loadEnv } from './env.js';
loadEnv();
const { createApp } = await import('./app.js');
const { openDb } = await import('./db.js');

const { ROOT } = await import('./env.js');
const { pancakeFeature } = await import('./pancake/feature.js');
const { zaloFeature } = await import('./zalo/feature.js');
const { dreamFeature } = await import('./dream/feature.js');
const { outreachFeature } = await import('./zalo-outreach/feature.js');
const { marketingFeature } = await import('./marketing/feature.js');
const { insightsFeature } = await import('./marketing/insights/feature.js');
const { youtubeFeature } = await import('./marketing/youtube/feature.js');
const { instagramFeature } = await import('./marketing/instagram/feature.js');
const { analysisFeature } = await import('./marketing/analysis/feature.js');
const { channelFeature } = await import('./marketing/channel/feature.js');
const { contentAuditFeature } = await import('./marketing/audit/feature.js');
const { brainFeature } = await import('./brain/feature.js');
const { learnFeature } = await import('./learn/feature.js');
const { genbotFeature } = await import('./genbot/supervisor.js');
const { mcpFeature } = await import('./mcp/feature.js');
const { studioFeature } = await import('./studio/feature.js');
const { flowFeature } = await import('./flow/feature.js');
const { jarvisFeature } = await import('./jarvis/feature.js');
const { connectionsFeature } = await import('./connections/feature.js');
const { keToanFeature } = await import('./ke-toan/feature.js');
const { commerceFeature } = await import('./commerce/channels.js'); // [BW]
const { zaloOaFeature } = await import('./zalo-oa/service.js'); // [BW]
const { bluewindFeature } = await import('./bluewind/seed.js'); // [BW]
const { dailyOpsFeature } = await import('./daily-ops/feature.js');
type Ctx = import('./context.js').ServerContext;

const port = Number(process.env.AIOS_PORT) || 4580;
const ctx: Ctx = { db: openDb(), dataDir: path.join(ROOT, 'data'), log: (m) => console.log(m) };
// Khởi tạo khoá khi mở server để runner kết nối được cả trước lần mở hộp thư đầu tiên.
const { runnerSecret } = await import('./care/agent-runner.js');
runnerSecret(ctx.dataDir);
const app = createApp({ ctx });
// AI Thumbnail Studio: ảnh đang tạo dở lúc tắt máy chủ không còn tiến trình Codex nào chạy
(await import('./thumbnails/service.js')).recoverThumbnails(ctx);

// Bản build: server phục vụ luôn giao diện apps/web/dist, nên chỉ cần một lệnh `npm start` và một cổng.
const webDist = path.resolve(import.meta.dirname, '../../web/dist');
if (existsSync(path.join(webDist, 'index.html'))) {
  // Đọc lại mỗi lần: build web mới đổi tên file assets, đọc một lần lúc khởi động sẽ trỏ tới file đã xoá (trang trắng).
  const indexHtml = () => readFileSync(path.join(webDist, 'index.html'), 'utf8');
  // [BW] Mọi file tĩnh của bản build (assets, favicon, ảnh/video trong public/media…); không có file thì đi tiếp.
  const serveWeb = serveStatic({ root: path.relative(process.cwd(), webDist) });
  app.use('*', (c, next) => (c.req.path.startsWith('/api/') ? next() : serveWeb(c, next)));
  // Đường dẫn của React Router (/care, /dream…) đều trả index.html; /api/* không rơi vào đây.
  app.get('*', (c) => (c.req.path.startsWith('/api/') || c.req.path.startsWith('/assets/') ? c.notFound() : c.html(indexHtml())));
}
serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => console.log(`AIOS server: http://127.0.0.1:${port}`));

// Tiến trình nền của từng tính năng: bật sau khi server lên, tắt gọn khi nhận SIGINT/SIGTERM.
const features = [genbotFeature, zaloFeature, dreamFeature, marketingFeature, insightsFeature, analysisFeature, channelFeature, youtubeFeature, brainFeature, learnFeature, mcpFeature, studioFeature, flowFeature, jarvisFeature];
features.push(instagramFeature);
features.push(contentAuditFeature); // sau analysisFeature/channelFeature
features.push(connectionsFeature);
features.push(keToanFeature); // sau brainFeature: chép skill kế toán vào Kho kiến thức
features.push(pancakeFeature);
features.push(outreachFeature); // sau zaloFeature: cần phiên Zalo đã nạp
features.push(commerceFeature); // [BW] đồng bộ đơn sàn 10 phút/lần
features.push(zaloOaFeature); // [BW] Zalo OA: hỏi tin mới 20 giây/lần
features.unshift(bluewindFeature); // [BW] chép tài liệu thương hiệu vào Kho trước khi Kho khởi động
features.push(dailyOpsFeature); // bot Telegram check-in/check-out, nhắc việc, báo cáo quản lý
for (const f of features) {
  try {
    await f.start(ctx);
  } catch (e) {
    console.error(`Không bật được tính năng ${f.name}:`, e);
  }
}
let stopping = false;
const shutdown = async () => {
  if (stopping) return;
  stopping = true;
  for (const f of features.reverse()) await Promise.resolve(f.stop()).catch(() => {});
  ctx.db.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
