import { bodyLimit } from 'hono/body-limit';
import { spaStoresFor } from './modules/spa/stores.js';
import { execFile, spawn as nodeSpawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import type { GenbotFrameInfo, HealthResponse } from '@aios/shared';
import { winAppDir } from './genbot/supervisor.js';
import { detectGenbotUi, ensureEmbedOrigin, externalFrameUrl, pageOrigin, probeEmbed, sameHostAs } from './genbot/ui.js';
import type { ServerContext } from './context.js';
import { genbotBotsRoutes } from './genbot/routes.js';
import { genbotRoutinesRoutes } from './genbot/routines.js';
import { zaloRoutes } from './zalo/routes.js';
import { outreachDirectoryRoutes } from './zalo-outreach/routes-directory.js';
import { outreachSendRoutes } from './zalo-outreach/routes-send.js';
import { careRoutes } from './care/routes.js';
import { careAgentAdminRoutes } from './care/agent-admin-routes.js';
import { pancakeHookRoutes, pancakeRoutes } from './pancake/routes.js';
import { agentGatewayRoutes } from './care/agent-gateway.js';
import { agentRunnerRoutes } from './care/agent-runner.js';
import { dreamRoutes } from './dream/routes.js';
import { scrapersRoutes } from './scrapers/routes.js';
import { studioRoutes } from './studio/routes.js';
import { flowRoutes } from './flow/routes.js';
import { castRoutes } from './cast/routes.js';
import { kolRoutes } from './kol/routes.js';
import { refsRoutes } from './refs/routes.js';
import { ugcRoutes } from './ugc/routes.js';
import { videoLibraryRoutes } from './video-library/routes.js';
import { videoTemplatesRoutes } from './video-templates/routes.js';
import { composioRoutes } from './composio/routes.js';
import { connectionsRoutes } from './connections/routes.js';
import { marketingRoutes } from './marketing/routes.js';
import { youtubeRoutes } from './marketing/youtube/routes.js';
import { instagramRoutes } from './marketing/instagram/routes.js';
import { analysisRoutes } from './marketing/analysis/routes.js';
import { channelRoutes } from './marketing/channel/routes.js';
import { contentAuditRoutes } from './marketing/audit/routes.js';
import { insightsRoutes } from './marketing/insights/routes.js';
import { productsRoutes } from './products/routes.js';
import { crmRoutes } from './crm/routes.js';
import { brainRoutes } from './brain/routes.js';
import { subscriptionsRoutes } from './subscriptions/routes.js';
import { memoryRoutes } from './brain/memory-routes.js';
import { jarvisRoutes } from './jarvis/routes.js';
import { learnRoutes } from './learn/routes.js';
import { kaneRoutes } from './kane/routes.js';
import { channelsRoutes } from './channels/routes.js';
import { publishRoutes } from './publish/routes.js';
import { nicheRoutes } from './niches/routes.js';
import { missionControlRoutes } from './mission-control/routes.js';
import { keToanRoutes } from './ke-toan/routes.js';
import { storyboardRoutes } from './storyboard/routes.js';
import { businessRoutes } from './business/routes.js';
import { contentRoutes, mcpLinkRoutes, mcpRoutes } from './mcp/routes.js';
import { getDefaultBaseUrl } from './bots/service.js';
import { genbotServerState } from './genbot/supervisor.js';
import { marketingWorkspaceRoutes } from './marketing/workspace/routes.js';
import { agentTasksRoutes } from './agent-tasks/routes.js';
import { createAuth } from './auth/index.js';
import { authRoutes } from './auth/routes.js';
import { passcodeAdminRoutes } from './auth/passcode-routes.js';
import type { AuthDeps, AuthVars } from './auth/types.js';
import { spaRoutes } from './modules/spa/routes.js';
import { brandingRoutes } from './branding/routes.js';
import { settingsOf } from './pg/settings.js';

export const VERSION = '0.2.0';

export function genbotBaseUrl(): string {
  return (process.env.GENBOT_BASE_URL?.trim() || 'http://127.0.0.1:8800').replace(/\/+$/, '');
}

export async function createApp(deps: { ctx?: ServerContext; auth?: AuthDeps }): Promise<Hono> {
  const app = new Hono<{ Variables: AuthVars }>();

  // Đăng nhập bằng GenBot (GB-SSO). Phải đăng ký TRƯỚC mọi route để chạy trước chúng. Không có ctx (không có DB) thì bỏ qua.
  const auth = deps.ctx ? createAuth(deps.ctx.db, { ...deps.auth, spaLoginPg: deps.auth?.spaLoginPg ?? deps.ctx.spaLogin }) : null;
  app.use('*', async (c, next) => {
    if (auth) return auth.securityHeaders(c, next);
    return next();
  });
  // Machine-only callback. Authentication is the HMAC over the original request bytes.
  if (deps.ctx) {
    const ctx = deps.ctx;
    app.post('/api/hooks/spa/sepay', bodyLimit({ maxSize: 65536 }), async c => {
      const ok = await spaStoresFor(ctx).sepay.receive(await c.req.text(),
        c.req.header('X-SePay-Timestamp') ?? '', c.req.header('X-SePay-Signature') ?? '');
      return c.json({ success: ok }, ok ? 200 : 401);
    });
  }
  if (auth) {
    app.use('/api/*', auth.classify);
    app.use('/api/*', auth.originCheck);
    app.use('/api/*', auth.guard);
    app.route('/api/auth', authRoutes(auth));
    app.route('/api/passcodes', passcodeAdminRoutes(auth));
  }

  // Mỗi tính năng một router riêng, sở hữu thư mục src/<tên>/ của nó.
  if (deps.ctx) {
    app.route('/api/genbot', genbotBotsRoutes(deps.ctx));
    app.route('/api/genbot', genbotRoutinesRoutes());
    app.route('/api/agent-tasks', agentTasksRoutes(deps.ctx));
    app.route('/api/zalo', zaloRoutes(deps.ctx));
    app.route('/api/zalo-outreach', outreachDirectoryRoutes(deps.ctx));
    app.route('/api/zalo-outreach', outreachSendRoutes(deps.ctx));
    app.route('/api/care-agents', careAgentAdminRoutes(deps.ctx));
    app.route('/api/care', careRoutes(deps.ctx));
    app.route('/api/pancake', pancakeRoutes(deps.ctx));
    app.route('/api/hooks/agent', agentGatewayRoutes(deps.ctx));
    app.route('/api/hooks/runner', agentRunnerRoutes(deps.ctx));
    app.route('/api/hooks', pancakeHookRoutes(deps.ctx));
    app.route('/api/dream', dreamRoutes(deps.ctx));
    app.route('/api/scrapers', scrapersRoutes(deps.ctx));
    app.route('/api/studio', studioRoutes(deps.ctx));
    app.route('/api/flow', flowRoutes(deps.ctx));
    app.route('/api/cast', castRoutes(deps.ctx));
    app.route('/api/kols', kolRoutes(deps.ctx));
    app.route('/api/refs', refsRoutes(deps.ctx));
  app.route('/api/ugc', ugcRoutes(deps.ctx));
  app.route('/api/videos', videoLibraryRoutes(deps.ctx));
    app.route('/api/video-templates', videoTemplatesRoutes(deps.ctx));
    app.route('/api/composio', composioRoutes(deps.ctx));
    app.route('/api/connections', connectionsRoutes(deps.ctx));
    app.route('/api/marketing/workspace', marketingWorkspaceRoutes(deps.ctx));
    app.route('/api/marketing/youtube', youtubeRoutes(deps.ctx));
    app.route('/api/marketing/instagram', instagramRoutes(deps.ctx));
    app.route('/api/marketing/analysis', analysisRoutes(deps.ctx));
    app.route('/api/marketing/channel', channelRoutes(deps.ctx));
    app.route('/api/content-audit', contentAuditRoutes(deps.ctx));
    app.route('/api/marketing/insights', insightsRoutes(deps.ctx));
    app.route('/api/marketing', marketingRoutes(deps.ctx));
    app.route('/api/products', productsRoutes(deps.ctx));
    app.route('/api/crm', crmRoutes(deps.ctx));
    app.route('/api/memory', memoryRoutes(deps.ctx));
    app.route('/api/brain', brainRoutes(deps.ctx));
    app.route('/api/subscriptions', subscriptionsRoutes(deps.ctx));
    app.route('/api/jarvis', jarvisRoutes(deps.ctx));
    app.route('/api/learn', learnRoutes(deps.ctx));
    app.route('/api/kane', kaneRoutes(deps.ctx));
    app.route('/api/channels', channelsRoutes(deps.ctx));
    app.route('/api/brands', publishRoutes(deps.ctx));
    app.route('/api/niches', nicheRoutes(deps.ctx));
    app.route('/api/mission-control', missionControlRoutes(deps.ctx));
    // /api/accounting: tên tiếng Anh giao diện dùng; /api/ke-toan giữ cho bot và link cũ.
    app.route('/api/accounting', keToanRoutes(deps.ctx));
    app.route('/api/ke-toan', keToanRoutes(deps.ctx));
    app.route('/api/storyboard', await storyboardRoutes(deps.ctx));
    app.route('/api/business', businessRoutes(deps.ctx));
    app.route('/api/mcp', mcpRoutes(deps.ctx));
    app.route('/api/mcp-link', mcpLinkRoutes(deps.ctx));
    app.route('/api/content', contentRoutes(deps.ctx));
    app.route('/api/spa', spaRoutes(deps.ctx));
    app.route('/api/branding', brandingRoutes(deps.ctx));
  }

  app.get('/api/health', async (c) => {
    // Địa chỉ chủ lưu (bảng settings) được ưu tiên hơn biến môi trường.
    let baseUrl = deps.ctx ? getDefaultBaseUrl(deps.ctx).replace(/\/+$/, '') : genbotBaseUrl();
    let reachable = false;
    let error: string | undefined;
    const probe = async (url: string) => {
      try {
        await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(1500) });
        return null; // any HTTP answer counts
      } catch (e) {
        return e instanceof Error && e.name === 'TimeoutError' ? 'Hết thời gian chờ GenBot (1,5 giây).' : 'Không kết nối được GenBot.';
      }
    };
    error = (await probe(baseUrl)) ?? undefined;
    // Máy đã có app GenBot desktop mà cổng 8799 bị chiếm thì app chạy ở 18799/28799, Bot API ở cổng kế tiếp (18800/28800).
    // Chủ chưa tự đặt địa chỉ thì đi theo app đang chạy.
    const explicit = Boolean(process.env.GENBOT_BASE_URL?.trim()) || Boolean(deps.ctx && settingsOf(deps.ctx.db).get('genbot.baseUrl'));
    if (error && !explicit) {
      const ui = await detectGenbotUi();
      const port = ui ? Number(new URL(ui).port) : 0;
      if (port && port !== 8799) {
        const alt = `http://127.0.0.1:${port + 1}`;
        const altError = await probe(alt);
        if (!altError) {
          baseUrl = alt;
          error = undefined;
        }
      }
    }
    reachable = !error;
    const body: HealthResponse = { ok: true, version: VERSION, genbot: { baseUrl, reachable, ...(error ? { error } : {}) } };
    return c.json(body);
  });

  // Mở app GenBot desktop trên máy này (macOS: open -a GenBot; Windows: GenBot.exe trong %LOCALAPPDATA%\Programs\genbot).
  // Không truyền gì từ người dùng vào lệnh.
  app.post('/api/genbot/open', async (c) => {
    const winDir = process.platform === 'win32' ? winAppDir() : null;
    if (process.platform !== 'darwin' && !winDir) return c.json({ ok: false, error: 'Chỉ mở tự động được trên macOS và Windows. Hãy mở app GenBot bằng tay.' }, 400);
    const result = await new Promise<{ ok: boolean; error?: string }>((done) => {
      if (winDir) {
        const exe = path.join(winDir, 'GenBot.exe');
        if (!fs.existsSync(exe)) return done({ ok: false, error: 'Không thấy GenBot.exe. Kiểm tra đã cài GenBot chưa.' });
        try {
          nodeSpawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
          return done({ ok: true });
        } catch {
          return done({ ok: false, error: 'Không mở được app GenBot.' });
        }
      }
      execFile('open', ['-a', 'GenBot'], { timeout: 10_000 }, (err) =>
        done(err ? { ok: false, error: 'Không mở được app GenBot. Kiểm tra đã cài GenBot trong Applications chưa.' } : { ok: true }),
      );
    });
    return c.json(result, result.ok ? 200 : 500);
  });

  // GenBot tự cho nhúng (GB-EMBED): trình duyệt trên máy này vào thẳng với quyền chủ, frame-ancestors có origin của AIOS.
  // AIOS chỉ trỏ iframe vào GenBot; bản GenBot cũ chưa có GB-EMBED thì báo rõ thay vì hiện màn đăng nhập genbot.io.
  app.get('/api/genbot/frame', async (c) => {
    // Truy cập từ xa (qua tunnel): khung dùng địa chỉ GenBot công khai, GenBot cho nhúng qua --embed-origin.
    if (auth && !c.get('localDirect')) {
      const pub = auth.config.genbotPublicOrigin;
      if (pub) return c.json<GenbotFrameInfo>({ running: true, frameUrl: `${pub}/` });
      return c.json<GenbotFrameInfo>({
        running: false,
        frameUrl: null,
        reason: 'Chủ máy chưa đặt AIOS_GENBOT_PUBLIC_URL (ví dụ https://bot.congty.vn) nên chưa nhúng GenBot khi truy cập từ xa được.',
      });
    }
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
    // Trang AIOS đang mở phải nằm trong danh sách nhúng của GenBot, nếu không iframe chỉ hiện trang lỗi.
    const origin = pageOrigin(c.req.header('origin'), c.req.header('referer'));
    if (origin) {
      const allowed = await ensureEmbedOrigin(ui, origin);
      if (allowed !== 'ok') {
        return c.json<GenbotFrameInfo>({
          running: false,
          frameUrl: null,
          reason:
            allowed === 'fixed'
              ? `GenBot chỉ cho nhúng các địa chỉ đặt lúc khởi động, chưa có ${origin}. Mở AIOS bằng http://127.0.0.1:5273 hoặc thêm địa chỉ này vào OMB_EMBED_ORIGINS.`
              : `GenBot chưa cho ${origin} nhúng. Mở AIOS bằng http://127.0.0.1:5273, hoặc thêm địa chỉ này ở GenBot › Cài đặt › Thiết bị › Nhúng.`,
        });
      }
    }
    return c.json<GenbotFrameInfo>({ running: true, frameUrl: `${sameHostAs(ui, origin)}/` });
  });

  return app as unknown as Hono;
}
