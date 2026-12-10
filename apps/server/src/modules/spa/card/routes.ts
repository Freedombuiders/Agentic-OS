// Lenxy SMP — /api/spa: gói liệu trình, thẻ liệu trình và thẻ trả trước.
// Dữ liệu đi qua stores.cards (SQLite cũ hoặc Postgres; transaction + audit nằm trong store),
// route chỉ lo đọc body, kiểm quyền và Idempotency-Key cho lệnh ghi buổi/tiền.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import {
  SpaCardExtendInput,
  SpaCardListQuery,
  SpaCardRevokeInput,
  SpaCardUseInput,
  SpaCardVoidInput,
  SpaPackageInput,
  SpaPackagePatch,
  SpaPrepaidCardInput,
  SpaPrepaidValueInput,
  SpaScalpZone,
  SpaSessionPhotoKind,
  SpaSessionReportInput,
  SPA_SESSION_PHOTO_BYTES,
  SPA_SESSION_PHOTO_MAX,
} from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import { requirePerm } from '../perm.js';
import { CARD_EXPIRED_MSG, SpaCardError } from './repo.js';
import { pathParam } from '../http.js';
import { SpaIdempotencyError, type IdemRequest } from '../db/idempotency.js';
import { pgError, PG_FK_VIOLATION, PG_UNIQUE_VIOLATION } from '../db/pg.js';
import type { SpaStores } from '../stores.js';
import type { SpaStoredImage } from '../catalog/images.js';
import { readImageFile, removeImageFile, saveImage } from '../catalog/media.js';

export { issueCardsForOrder } from './repo.js';

export function spaCardRoutes(ctx: ServerContext, stores: SpaStores): Hono {
  const app = new Hono();
  const s = stores.cards;

  app.onError((err, c) => {
    if (err instanceof SpaCardError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    if (err instanceof SpaIdempotencyError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    if (err instanceof z.ZodError) {
      const first = err.issues[0];
      return c.json(
        { error: { code: 'bad_request', message: first?.message ?? 'Dữ liệu không hợp lệ.', field: first?.path.join('.') } },
        400,
      );
    }
    const pe = pgError(err);
    if (pe?.code === PG_UNIQUE_VIOLATION) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    if (pe?.code === PG_FK_VIOLATION) {
      return c.json({ error: { code: 'bad_request', message: 'Dữ liệu tham chiếu (khách, dịch vụ, nhân viên…) không tồn tại.' } }, 422);
    }
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    ctx.log(`[spa/card] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });

  /** Body JSON, luôn là object. */
  const body = async (c: Context): Promise<unknown> => {
    const b = await c.req.json().catch(() => null);
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new SpaCardError('Dữ liệu gửi lên không hợp lệ.', 400);
    return b;
  };
  /** Nhân viên thực hiện. requirePerm đã bảo đảm actor tồn tại trước khi handler chạy. */
  const actor = async (c: Context): Promise<string> => {
    const a = c.get('actor') as { staffId?: string; id?: string } | undefined;
    return s.resolveActor(a?.staffId ?? a?.id ?? null);
  };

  /**
   * Lệnh ghi buổi/tiền qua Idempotency-Key (tuỳ chọn). scope = lệnh + id (vd card.use:<cardId>), không theo URL.
   * Replay trả nguyên kết quả cũ kèm header Idempotency-Replayed.
   */
  const idem = async <T>(c: Context, scope: string, actorId: string, payload: unknown, run: () => Promise<T>): Promise<T> => {
    const key = c.req.header('Idempotency-Key')?.trim();
    const req: IdemRequest | null = key ? { scope, key, actorId, payload } : null;
    const out = await stores.idempotency.run(req, run);
    if (out.replay) c.header('Idempotency-Replayed', 'true');
    return out.body;
  };

  /**
   * Thẻ quá hạn: lệnh trừ buổi/tiêu ví báo 409 và cả transaction cuộn lại. Đánh dấu 'expired' bằng một lệnh riêng
   * SAU đó để trạng thái thẻ không mãi "active" (bản SQLite đã tự đánh dấu trước → lệnh này là no-op).
   */
  const onExpired = async <T>(run: () => Promise<T>, msg: string, mark: () => Promise<boolean>): Promise<T> => {
    try {
      return await run();
    } catch (err) {
      if (err instanceof SpaCardError && err.message === msg) await mark().catch(() => false);
      throw err;
    }
  };

  // ---------------- Gói liệu trình ----------------

  app.get('/packages', requirePerm('package.list'), async (c) =>
    c.json(await s.listPackages({ q: c.req.query('q'), status: c.req.query('status') })),
  );

  app.post('/packages', requirePerm('package.create'), async (c) => {
    const input = SpaPackageInput.parse(await body(c));
    return c.json(await s.createPackage(input, await actor(c)), 201);
  });

  app.get('/packages/:id', requirePerm('package.list'), async (c) => c.json(await s.getPackage(pathParam(c))));

  app.patch('/packages/:id', requirePerm('package.edit'), async (c) => {
    const patch = SpaPackagePatch.parse(await body(c));
    return c.json(await s.updatePackage(pathParam(c), patch, await actor(c)));
  });

  // ---------------- Thẻ liệu trình ----------------

  app.get('/cards', requirePerm('card.list'), async (c) => c.json(await s.listCards(SpaCardListQuery.parse(c.req.query()))));

  // Đặt TRƯỚC /cards/:id, nếu không "unused-value" sẽ bị nuốt thành mã thẻ.
  app.get('/cards/unused-value', requirePerm('report.card'), async (c) => c.json(await s.unusedValue()));

  /** Phát hành thẻ cho một đơn đã bán gói. Gọi lại không sinh thẻ trùng. */
  app.post('/cards/issue', requirePerm('card.issue'), async (c) => {
    const b = z.object({ order_id: z.string().min(1, 'Thiếu mã đơn hàng.') }).parse(await body(c));
    return c.json({ cards: await s.issueCardsForOrder(b.order_id, await actor(c)) }, 201);
  });

  app.get('/cards/:id', requirePerm('card.view'), async (c) => c.json(await s.cardDetail(pathParam(c))));

  app.post('/cards/:id/use', requirePerm('card.session.use'), async (c) => {
    const id = pathParam(c);
    const input = SpaCardUseInput.parse(await body(c));
    const who = await actor(c);
    return c.json(
      await onExpired(
        () => idem(c, `card.use:${id}`, who, input, () => s.useCard(id, input, who)),
        CARD_EXPIRED_MSG,
        () => s.markCardExpiredIfDue(id, input.used_at ?? null, who),
      ),
    );
  });

  app.post('/cards/:id/usages/:usageId/void', requirePerm('card.session.void'), async (c) => {
    const id = pathParam(c);
    const usageId = pathParam(c, 'usageId');
    const b = SpaCardVoidInput.parse(await body(c));
    const who = await actor(c);
    return c.json(await idem(c, `card.void:${usageId}`, who, { card_id: id, reason: b.reason }, () => s.voidUsage(id, usageId, b.reason, who)));
  });

  app.post('/cards/:id/extend', requirePerm('card.extend'), async (c) => {
    const b = SpaCardExtendInput.parse(await body(c));
    return c.json(await s.extendCard(pathParam(c), b.expires_at, b.reason ?? null, await actor(c)));
  });

  app.post('/cards/:id/revoke', requirePerm('card.revoke'), async (c) => {
    const b = SpaCardRevokeInput.parse(await body(c));
    return c.json(await s.revokeCard(pathParam(c), b.reason, await actor(c)));
  });

  // ---------------- Báo cáo tình trạng theo buổi ----------------
  // Một buổi = một đơn trừ buổi (order_id của spa_card_usage). Xem báo cáo cần quyền xem thẻ; ghi cần quyền trừ buổi
  // (người check-in khách là người chụp ảnh, soi và nhập chỉ số).

  const reports = stores.reports;
  const ip = (c: Context): string | undefined => c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || undefined;

  app.get('/cards/:id/reports', requirePerm('card.view'), async (c) => c.json({ items: await reports.listReports(pathParam(c)) }));

  app.put('/cards/:id/visits/:orderId/report', requirePerm('card.session.use'), async (c) => {
    const input = SpaSessionReportInput.parse(await body(c));
    return c.json(await reports.saveReport(pathParam(c), pathParam(c, 'orderId'), input, await actor(c), ip(c)));
  });

  /** Tải ảnh multipart: trường `files` (một hoặc nhiều), `kind` = thuc_te | soi, `zone` (bắt buộc với ảnh soi). */
  app.post('/cards/:id/visits/:orderId/report/photos', requirePerm('card.session.use'), async (c) => {
    const form = await c.req.parseBody({ all: true }).catch(() => null);
    const one = (v: unknown) => (Array.isArray(v) ? v[0] : v);
    const kind = SpaSessionPhotoKind.parse(one(form?.kind));
    const zoneRaw = one(form?.zone);
    const zone = typeof zoneRaw === 'string' && zoneRaw ? SpaScalpZone.parse(zoneRaw) : null;
    const raw = form?.files ?? form?.['files[]'];
    const files = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter((f): f is File => typeof f !== 'string');
    if (!files.length) throw new SpaCardError('Chưa chọn ảnh nào.', 400);
    if (files.length > SPA_SESSION_PHOTO_MAX) throw new SpaCardError(`Mỗi lần tải tối đa ${SPA_SESSION_PHOTO_MAX} ảnh.`, 400);
    const big = files.find((f) => f.size > SPA_SESSION_PHOTO_BYTES);
    if (big) throw new SpaCardError(`Ảnh "${big.name}" lớn hơn ${SPA_SESSION_PHOTO_BYTES / 1024 / 1024} MB.`, 400);
    const saved: SpaStoredImage[] = [];
    try {
      for (const f of files) {
        const one = saveImage(ctx.dataDir, new Uint8Array(await f.arrayBuffer()), 'spa-session-media');
        if (!one) throw new SpaCardError(`"${f.name}" không phải ảnh JPG, PNG, WebP hoặc GIF.`, 400);
        saved.push(one);
      }
      const who = await actor(c);
      return c.json(await reports.addReportPhotos(pathParam(c), pathParam(c, 'orderId'), kind, zone, saved, who, ip(c)), 201);
    } catch (e) {
      // Ghi DB hỏng (buổi không thuộc thẻ, quá số ảnh…) thì bỏ file vừa ghi, không để file mồ côi.
      for (const f of saved) removeImageFile(ctx.dataDir, f.file, 'spa-session-media');
      throw e;
    }
  });

  app.delete('/cards/:id/report-photos/:photoId', requirePerm('card.session.use'), async (c) => {
    const out = await reports.deleteReportPhoto(pathParam(c), pathParam(c, 'photoId'), await actor(c), ip(c));
    removeImageFile(ctx.dataDir, out.file, 'spa-session-media');
    return c.json(out.report);
  });

  // Ảnh khách hàng: chỉ người xem được thẻ mới mở được. Tên file là uuid nên cache lâu được.
  app.get('/session-media/:file', requirePerm('card.view'), async (c) => {
    const f = readImageFile(ctx.dataDir, c.req.param('file') ?? '', 'spa-session-media');
    if (!f) return c.json({ error: { code: 'not_found', message: 'Không có ảnh.' } }, 404);
    return new Response(Buffer.from(f.bytes), { headers: { 'content-type': f.mime, 'cache-control': 'private, max-age=31536000, immutable' } });
  });

  // ---------------- Thẻ trả trước (ví khách) ----------------

  app.get('/prepaid-values', requirePerm('prepaid.list'), async (c) => c.json({ items: await s.listPrepaidValues() }));

  app.post('/prepaid-values', requirePerm('prepaid.value.create'), async (c) => {
    const input = SpaPrepaidValueInput.parse(await body(c));
    return c.json(await s.createPrepaidValue(input, await actor(c)), 201);
  });

  app.patch('/prepaid-values/:id', requirePerm('prepaid.value.edit'), async (c) => {
    const patch = SpaPrepaidValueInput.partial().parse(await body(c));
    return c.json(await s.updatePrepaidValue(pathParam(c), patch, await actor(c)));
  });

  app.get('/prepaid-cards', requirePerm('prepaid.list'), async (c) =>
    c.json({ items: await s.listPrepaidCards({ customer_id: c.req.query('customer_id'), status: c.req.query('status') }) }),
  );

  app.post('/prepaid-cards', requirePerm('prepaid.sell'), async (c) => {
    const input = SpaPrepaidCardInput.parse(await body(c));
    return c.json(await s.sellPrepaidCard(input, await actor(c)), 201);
  });

  app.get('/prepaid-cards/:id/txns', requirePerm('prepaid.view'), async (c) => c.json({ items: await s.prepaidTxns(pathParam(c)) }));

  // Tiêu ví KHÔNG có endpoint riêng (mục 6.2): POST /prepaid-cards/:id/spend cũ chỉ ghi sổ ví, không sinh phiếu thu,
  // và web không dùng. Trả đơn bằng ví = thu tiền đơn với method 'tk_tra_truoc' + prepaid_card_id
  // (POST /orders/:id/payments hoặc payments[] lúc tạo đơn) — phiếu thu và giao dịch ví âm ghi trong cùng transaction.

  return app;
}
