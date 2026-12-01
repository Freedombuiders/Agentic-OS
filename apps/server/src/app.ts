import { execFile } from 'node:child_process';
import { Hono } from 'hono';
import type { GenbotFrameInfo, HealthResponse } from '@aios/shared';
import { detectGenbotUi, externalFrameUrl, probeEmbed } from './genbot/ui.js';
import type { ServerContext } from './context.js';
import { genbotBotsRoutes } from './genbot/routes.js';
import { zaloRoutes } from './zalo/routes.js';
import { careRoutes } from './care/routes.js';
import { dreamRoutes } from './dream/routes.js';
import { marketingRoutes } from './marketing/routes.js';
import { commentsRoutes } from './marketing/comments/routes.js';
import { composioRoutes } from './composio/routes.js';
import { youtubeRoutes } from './marketing/youtube/routes.js';
import { analysisRoutes } from './marketing/analysis/routes.js';
import { channelRoutes } from './marketing/channel/routes.js';
import { insightsRoutes } from './marketing/insights/routes.js';
import { productsRoutes } from './products/routes.js';
import { growthRoutes } from './growth/routes.js';
import { brainRoutes } from './brain/routes.js';
import { learnRoutes } from './learn/routes.js';
import { expertsRoutes } from './experts/routes.js';
import { getDefaultBaseUrl } from './bots/service.js';
import { genbotServerState } from './genbot/supervisor.js';

export const VERSION = '0.2.0';

export function genbotBaseUrl(): string {
  return (process.env.GENBOT_BASE_URL?.trim() || 'http://127.0.0.1:8800').replace(/\/+$/, '');
}

export function createApp(deps: { ctx?: ServerContext }): Hono {
  const app = new Hono();

  // Mỗi tính năng một router riêng, sở hữu thư mục src/<tên>/ của nó.
  if (deps.ctx) {
    app.route('/api/genbot', genbotBotsRoutes(deps.ctx));
    app.route('/api/zalo', zaloRoutes(deps.ctx));
    app.route('/api/care', careRoutes(deps.ctx));
    app.route('/api/dream', dreamRoutes(deps.ctx));
    app.route('/api/composio', composioRoutes(deps.ctx));
    app.route('/api/marketing/youtube', youtubeRoutes(deps.ctx));
    app.route('/api/marketing/analysis', analysisRoutes(deps.ctx));
    app.route('/api/marketing/channel', channelRoutes(deps.ctx));
    app.route('/api/marketing/insights', insightsRoutes(deps.ctx));
    app.route('/api/marketing/comments', commentsRoutes(deps.ctx));
    app.route('/api/marketing', marketingRoutes(deps.ctx));
    app.route('/api/products', productsRoutes(deps.ctx));
    app.route('/api/growth', growthRoutes(deps.ctx));
    app.route('/api/brain', brainRoutes(deps.ctx));
    app.route('/api/learn', learnRoutes(deps.ctx));
    app.route('/api/experts', expertsRoutes(deps.ctx));
  }

  app.get('/api/health', async (c) => {
    // Địa chỉ chủ lưu (bảng settings) được ưu tiên hơn biến môi trường.
    const baseUrl = deps.ctx ? getDefaultBaseUrl(deps.ctx).replace(/\/+$/, '') : genbotBaseUrl();
    let reachable = false;
    let error: string | undefined;
    try {
      await fetch(baseUrl, { redirect: 'manual', signal: AbortSignal.timeout(1500) });
      reachable = true; // any HTTP answer counts
    } catch (e) {
      error = e instanceof Error && e.name === 'TimeoutError' ? 'Hết thời gian chờ GenBot (1,5 giây).' : 'Không kết nối được GenBot.';
    }
    const body: HealthResponse = { ok: true, version: VERSION, genbot: { baseUrl, reachable, ...(error ? { error } : {}) } };
    return c.json(body);
  });

  // Mở app GenBot desktop trên máy này (macOS: open -a GenBot). Không truyền gì từ người dùng vào lệnh.
  app.post('/api/genbot/open', async (c) => {
    if (process.platform !== 'darwin') return c.json({ ok: false, error: 'Chỉ mở tự động được trên macOS. Hãy mở app GenBot bằng tay.' }, 400);
    const result = await new Promise<{ ok: boolean; error?: string }>((done) => {
      execFile('open', ['-a', 'GenBot'], { timeout: 10_000 }, (err) =>
        done(err ? { ok: false, error: 'Không mở được app GenBot. Kiểm tra đã cài GenBot trong Applications chưa.' } : { ok: true }),
      );
    });
    return c.json(result, result.ok ? 200 : 500);
  });

  // GenBot tự cho nhúng (GB-EMBED): trình duyệt trên máy này vào thẳng với quyền chủ, frame-ancestors có origin của AIOS.
  // AIOS chỉ trỏ iframe vào GenBot; bản GenBot cũ chưa có GB-EMBED thì báo rõ thay vì hiện màn đăng nhập genbot.io.
  app.get('/api/genbot/frame', async (c) => {
    const external = externalFrameUrl();
    if (external) return c.json<GenbotFrameInfo>({ running: true, frameUrl: external });
    const ui = await detectGenbotUi();
    if (!ui) {
      const st = genbotServerState();
      const reason =
        st.kind === 'starting' || st.kind === 'running'
          ? 'AIOS đang bật GenBot server, khung sẽ tự hiện sau vài giây…'
          : st.kind === 'missing' || st.kind === 'disabled' || st.kind === 'crashed'
            ? st.reason
            : 'Chưa thấy GenBot đang chạy trên máy này. Mở app GenBot rồi thử lại.';
      return c.json<GenbotFrameInfo>({ running: false, frameUrl: null, reason });
    }
    const embed = await probeEmbed(ui);
    if (embed !== 'on') {
      return c.json<GenbotFrameInfo>({
        running: false,
        frameUrl: null,
        reason:
          embed === 'off'
            ? 'GenBot đang tắt nhúng. Bật lại ở GenBot › Cài đặt › Thiết bị › Nhúng vào Open AgenticOS.'
            : 'Bản GenBot đang chạy chưa hỗ trợ nhúng vào AIOS (cần bản có GB-EMBED). Tắt app GenBot cũ để AIOS bật bản mới.',
      });
    }
    return c.json<GenbotFrameInfo>({ running: true, frameUrl: `${ui}/` });
  });

  return app;
}
