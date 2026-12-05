// Công cụ MCP "aios" cho phòng Bluewind: khoá sản phẩm, video quảng cáo theo công thức 8 bước, kiểm luật, dựng, QC.
// Bot gọi bluewind_guide đầu tiên. Tạo clip bằng MCP "flow" (flow_generate…): công cụ ở đây chỉ dựng prompt, ghi clip, nối, đo.
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  BW_BRAND_RULES, BW_CLIP_TRIM_SEC, BW_CONCEPTS, BW_PILLARS, BW_SECTION, BW_SPEED_MAX, BW_SPEED_MIN, BW_VOICE_MODE_LABEL,
  bwSceneSchema, bwVideoStatusSchema, type BwProduct, type BwScene, type BwVideo,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { BwError } from './errors.js';
import { lintScenes, lintText } from './lint.js';
import { assembleFinal, extractKeyframe, qcVideo } from './media.js';
import { buildScenePrompt, lockBlock } from './prompt.js';
import { createVideo, getProduct, getVideo, listProducts, listVideos, updateVideo, videoDir } from './service.js';
import { bluewindSkillDir } from './roster.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, a: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

const videoId = z.string().regex(/^bwv_[0-9a-f]{12}$/, 'Mã video dạng bwv_… (xem bluewind_video_list).');
const unresolved = (p: BwProduct) => p.conflicts.filter((c) => !c.resolved);

/** Cảnh báo bot phải nêu với chủ trước khi làm video có giá/chính sách. */
function productWarnings(p: BwProduct): string[] {
  const w: string[] = [];
  if (p.status !== 'verified') w.push(`Sản phẩm đang ở trạng thái "${p.status}" (chưa xác nhận): nêu với anh Hoàng và xin xác nhận trước khi làm video/bài có giá hoặc chính sách.`);
  const open = unresolved(p);
  if (open.length) w.push(`Còn ${open.length} mâu thuẫn nguồn chưa xử lý: ${open.map((c) => c.field).join('; ')}. Không nói phần đó với khách cho tới khi anh Hoàng chốt.`);
  if (!p.policy.warrantyVi) w.push('Bảo hành CHƯA xác nhận: không hứa bảo hành.');
  if (!p.policy.sizeExchangeVi) w.push('Chính sách đổi size CHƯA xác nhận: không hứa đổi size.');
  if (!p.lockTemplateEn) w.push('Chưa có khối khoá sản phẩm tiếng Anh: không tạo video AI cho sản phẩm này, nhờ anh Hoàng gửi ảnh thật và bổ sung khoá.');
  if (!p.colors.some((c) => c.photos.length)) w.push('Chưa có ảnh thật nào: không tạo video AI (ảnh thật là chuẩn duy nhất cho hình dáng giày).');
  return w;
}

function productView(p: BwProduct, colorId?: string) {
  const colors = p.colors.map((c) => {
    let lock: string | null = null;
    let lockProblem: string | null = null;
    try {
      lock = lockBlock(p, c.id);
    } catch (e) {
      lockProblem = e instanceof Error ? e.message : String(e);
    }
    return {
      id: c.id, name: c.name, descriptionVi: c.descriptionVi, colorwayEn: c.colorwayEn, lock, lockProblem,
      photos: c.photos.map((ph) => ({ file: ph.file, role: ph.role, label: ph.label, path: p.photoPaths[ph.file] ?? null })),
    };
  });
  return {
    id: p.id, slug: p.slug, name: p.name, status: p.status, priceVnd: p.priceVnd, sizeRange: p.sizeRange, summaryVi: p.summaryVi,
    soleNoteVi: p.soleNoteVi, materialsVi: p.materialsVi, allowedClaimsVi: p.allowedClaimsVi, bannedClaimsVi: p.bannedClaimsVi,
    limitsVi: p.limitsVi, policy: p.policy, conflicts: p.conflicts, notes: p.notes,
    colors: colorId ? colors.filter((c) => c.id === colorId) : colors,
    warnings: productWarnings(p),
  };
}

/** Mốc bắt đầu từng cảnh trong phim final: mỗi cảnh (trừ cuối) bị cắt còn 9,5 s. */
function sceneStarts(scenes: BwScene[]): number[] {
  const out: number[] = [];
  let t = 0;
  for (const _s of scenes) {
    out.push(Number(t.toFixed(2)));
    t += BW_CLIP_TRIM_SEC;
  }
  return out;
}
const lastClipSec = (scenes: BwScene[]): number | undefined => {
  const last = scenes[scenes.length - 1];
  return last && last.durationSec < BW_CLIP_TRIM_SEC ? last.durationSec : undefined;
};

function videoView(ctx: ServerContext, v: BwVideo) {
  let product: BwProduct | null = null;
  try {
    product = getProduct(ctx, v.productId);
  } catch { /* sản phẩm đã xoá */ }
  const doneClips = v.clips.filter((c) => c.status === 'done').length;
  const next =
    v.scenes.length === 0 ? 'Viết kịch bản 5 cảnh rồi bluewind_script_save.'
      : v.lint && !v.lint.ok ? 'Sửa lỗi kiểm luật rồi bluewind_script_save lại.'
        : v.status === 'script' ? 'Xin anh Hoàng duyệt kịch bản bằng chữ, rồi tạo clip (bluewind_prompt_build + flow_generate từng cảnh).'
          : doneClips < v.scenes.length ? `Mới có ${doneClips}/${v.scenes.length} clip: tạo tiếp clip chưa xong, ghi bằng bluewind_clip_report.`
            : !v.finalFile ? 'Đủ clip: bluewind_assemble.'
              : !v.qc ? 'bluewind_qc rồi Read từng khung đã trích.'
                : v.qc.ok ? 'QC đạt: giao file final (bluewind_video_update status done).' : 'QC chưa đạt: sửa đúng đoạn lỗi rồi dựng lại.';
  return { ...v, product: product ? { id: product.id, slug: product.slug, name: product.name, status: product.status, priceVnd: product.priceVnd } : null, dir: videoDir(ctx, v.id), next };
}

const GUIDE_STEPS = [
  '1. Brief & concept: chọn 1 concept (BW_CONCEPTS) và kiểu voice; bluewind_video_create.',
  '2. Kịch bản 5 cảnh, mỗi cảnh 1 ý 20–30 từ, chỉ dùng sự thật trong khoá sản phẩm; bluewind_script_save (tự kiểm luật). Gửi anh Hoàng duyệt bằng chữ.',
  '3. Prompt từng cảnh: bluewind_prompt_build (đủ 7 khối, khối khoá sản phẩm nguyên văn).',
  '4. Tạo clip ~10 s mỗi cảnh bằng MCP flow (flow_generate): cảnh 1 dùng ảnh thật làm khung đầu, cảnh sau dùng keyframe cuối clip trước; ghi bằng bluewind_clip_report. Mỗi clip tốn credit: chỉ chạy sau khi anh Hoàng duyệt kịch bản.',
  '5. Xử lý lỗi theo skill bluewind-video (clip ngang, dẫn truyện trong thoại, sai chi tiết giày, nhân vật trôi, đứng hình). Sửa đúng đoạn lỗi, không làm lại cả video.',
  '6. bluewind_assemble: cắt 9,5 s mỗi đoạn, nối bằng concat + mã hoá lại.',
  '7. bluewind_qc rồi Read từng khung đã trích; QC trên chính file final.',
  '8. Giao một lần, đủ bộ: chỉ file final, tên bluewind-<mã>-<màu>-<concept>-final.mp4; phụ đề chỉ thêm ở khâu dựng.',
];

export const BLUEWIND_TOOLS: Tool[] = [
  tool('bluewind_guide',
    'Phòng Bluewind (giày nữ Bluewind: Shopee + Facebook). GỌI ĐẦU TIÊN trong mọi việc Bluewind: luật thương hiệu, 5 trụ nội dung, 10 concept video, 8 bước làm video, danh sách sản phẩm trong khoá sản phẩm (kèm cảnh báo draft/mâu thuẫn), đường dẫn skill bluewind-video. Giá, size, chính sách CHỈ lấy từ bluewind_product_get.',
    z.object({}),
    (ctx) => ({
      section: BW_SECTION,
      pillars: BW_PILLARS,
      concepts: BW_CONCEPTS.map((c) => ({ id: c.id, name: c.name, pillar: c.pillar, angle: c.angle, voice: c.voice, colorHint: c.colorHint ?? null })),
      voiceModes: BW_VOICE_MODE_LABEL,
      rules: BW_BRAND_RULES.map((r) => ({ id: r.id, severity: r.severity, rule: r.rule, fix: r.fix })),
      steps: GUIDE_STEPS,
      products: listProducts(ctx).map((p) => ({ id: p.id, slug: p.slug, name: p.name, status: p.status, priceVnd: p.priceVnd, colors: p.colors.map((c) => c.id), openConflicts: unresolved(p).length })),
      skill: { name: 'bluewind-video', dir: bluewindSkillDir(), file: path.join(bluewindSkillDir(), 'SKILL.md') },
      limits: { trimSec: BW_CLIP_TRIM_SEC, flowMaxClipsPerBatch: 6, flowMaxReferences: 3 },
      note: 'Nếu danh sách sản phẩm trống: nhờ anh Hoàng bấm "Nạp sản phẩm mẫu" ở trang Bluewind.',
    })),

  tool('bluewind_product_list',
    'Phòng Bluewind: danh sách sản phẩm trong khoá sản phẩm (id, slug, tên, giá, size, trạng thái draft/verified, màu, số mâu thuẫn chưa xử lý).',
    z.object({}),
    (ctx) => ({ products: listProducts(ctx).map((p) => ({ id: p.id, slug: p.slug, name: p.name, status: p.status, priceVnd: p.priceVnd, sizeRange: p.sizeRange, colors: p.colors.map((c) => ({ id: c.id, name: c.name, photos: c.photos.length })), openConflicts: unresolved(p).length })) })),

  tool('bluewind_product_get',
    'Phòng Bluewind: khoá sản phẩm đầy đủ của một sản phẩm: giá, size, điều được/không được nói, giới hạn, chính sách đã xác nhận, mâu thuẫn nguồn, KHỐI LOCK tiếng Anh từng màu (chép nguyên văn vào prompt), đường dẫn ảnh thật trên máy (đính làm khung đầu/reference). `warnings` là điều phải nêu với anh Hoàng trước khi làm video có giá hay chính sách.',
    z.object({ productId: z.string().trim().min(1).max(80).describe('id bwp_… hoặc slug, vd german-trainer'), colorId: z.string().trim().max(30).optional() }),
    (ctx, a) => productView(getProduct(ctx, a.productId), a.colorId)),

  tool('bluewind_video_create',
    'Phòng Bluewind: tạo việc video quảng cáo (mã bwv_…) từ sản phẩm + màu + concept (K1–K10, xem bluewind_guide) + kiểu voice (direct = nhân vật nói trước ống kính, narration = thuyết minh phủ hình). Bước 1 của công thức. Sau đó viết kịch bản và bluewind_script_save.',
    z.object({
      title: z.string().trim().min(1).max(160), productId: z.string().trim().min(1).max(80).describe('id bwp_… hoặc slug'), colorId: z.string().trim().min(1).max(30),
      conceptId: z.string().trim().min(1).max(20), voiceMode: z.enum(['direct', 'narration']), brief: z.string().trim().max(2000).optional(),
    }),
    (ctx, a) => {
      const product = getProduct(ctx, a.productId);
      const v = createVideo(ctx, { title: a.title, productId: product.id, colorId: a.colorId, conceptId: a.conceptId, voiceMode: a.voiceMode, brief: a.brief ?? '' });
      return { ...videoView(ctx, v), warnings: productWarnings(product) };
    }),

  tool('bluewind_video_get',
    'Phòng Bluewind: đọc video bwv_…: brief, kịch bản các cảnh, kết quả kiểm luật, từng clip (đường dẫn file + keyframe), file final, báo cáo QC, thư mục làm việc và bước kế tiếp (`next`).',
    z.object({ videoId }),
    (ctx, a) => videoView(ctx, getVideo(ctx, a.videoId))),

  tool('bluewind_video_list',
    'Phòng Bluewind: danh sách video bwv_… (mới nhất trước), lọc theo sản phẩm được.',
    z.object({ productId: z.string().trim().max(80).optional() }),
    (ctx, a) => {
      const pid = a.productId ? getProduct(ctx, a.productId).id : undefined;
      return { videos: listVideos(ctx, { productId: pid }).map((v) => ({ id: v.id, title: v.title, productId: v.productId, colorId: v.colorId, conceptId: v.conceptId, status: v.status, scenes: v.scenes.length, clipsDone: v.clips.filter((c) => c.status === 'done').length, finalFile: v.finalFile, qcOk: v.qc?.ok ?? null, updatedAt: v.updatedAt })) };
    }),

  tool('bluewind_script_save',
    'Phòng Bluewind: ghi kịch bản 5 cảnh (scenes: n, durationSec ~10, line = lời thoại nguyên văn tiếng Việt, action = hành động & góc máy viết thẳng cho prompt, photoRole = ảnh thật làm khung đầu cảnh 1) và TỰ KIỂM LUẬT thương hiệu + giá/chính sách theo khoá sản phẩm. Trả lỗi (error) phải sửa và cảnh báo; chỉ gửi anh Hoàng duyệt khi không còn error. Thoại viết lời nói trực tiếp, không có phần dẫn truyện kiểu "Chị gái nói: …".',
    z.object({ videoId, scenes: z.array(bwSceneSchema).min(1).max(6) }),
    (ctx, a) => {
      const v = getVideo(ctx, a.videoId);
      const product = (() => { try { return getProduct(ctx, v.productId); } catch { return null; } })();
      const starts = sceneStarts(a.scenes);
      const scenes = [...a.scenes].sort((x, y) => x.n - y.n).map((s, i) => ({ ...s, startSec: s.startSec ?? starts[i] }));
      const lint = lintScenes(scenes, { product });
      const saved = updateVideo(ctx, v.id, { scenes, status: v.status === 'brief' ? 'script' : v.status, lint });
      const totalSec = Number((BW_CLIP_TRIM_SEC * (scenes.length - 1) + (lastClipSec(scenes) ?? BW_CLIP_TRIM_SEC)).toFixed(1));
      return { ok: lint.ok, lint, estimatedFinalSec: totalSec, next: lint.ok ? 'Gửi anh Hoàng kịch bản (từng cảnh: giây · lời · hình), chờ đồng ý bằng chữ rồi mới tạo clip.' : 'Sửa các lỗi error rồi lưu lại.', video: videoView(ctx, saved) };
    }),

  tool('bluewind_lint',
    'Phòng Bluewind: kiểm một đoạn chữ (caption, kịch bản, mô tả Shopee, câu trả lời inbox) theo luật thương hiệu Bluewind và, nếu truyền productId, theo giá/size/chính sách trong khoá sản phẩm. Trả issues (error = phải sửa, warn = nên xem).',
    z.object({ text: z.string().min(1).max(8000), productId: z.string().trim().max(80).optional() }),
    (ctx, a) => lintText(a.text, { product: a.productId ? getProduct(ctx, a.productId) : null })),

  tool('bluewind_prompt_build',
    'Phòng Bluewind: dựng prompt Flow tiếng Anh đủ 7 khối cho cảnh sceneN của video (hành động, KHỐI KHOÁ SẢN PHẨM nguyên văn, khung đầu, định dạng, cấm chữ, khoá tỷ lệ cơ thể, voice + thoại). Trả prompt, firstFramePath (ảnh thật cảnh 1 hoặc keyframe clip trước), referencePaths (tối đa 3), notes. Dùng NGUYÊN VĂN cho flow_generate; không viết tắt hay bỏ khối nào.',
    z.object({ videoId, sceneN: z.number().int().min(1).max(6) }),
    (ctx, a) => {
      const v = getVideo(ctx, a.videoId);
      const scene = v.scenes.find((s) => s.n === a.sceneN);
      if (!scene) throw new BwError(`Video chưa có cảnh ${a.sceneN}: lưu kịch bản bằng bluewind_script_save trước.`);
      const product = getProduct(ctx, v.productId);
      const prev = v.clips.find((c) => c.n === a.sceneN - 1);
      const idx = v.scenes.findIndex((s) => s.n === a.sceneN);
      return { sceneN: a.sceneN, trimSec: BW_CLIP_TRIM_SEC, ...buildScenePrompt({ product, colorId: v.colorId, voiceMode: v.voiceMode, scene, sceneIndex: idx, totalScenes: v.scenes.length, prevKeyframePath: prev?.keyframe ?? null }) };
    }),

  tool('bluewind_clip_report',
    'Phòng Bluewind: ghi clip thô của cảnh n sau khi flow_generate/flow_wait xong (file = đường dẫn mp4 trên máy). status done thì AIOS tự trích KEYFRAME cuối clip làm khung đầu cho cảnh sau (đọc lại bằng bluewind_video_get). Clip lỗi thì status failed + note, rồi tạo lại ĐÚNG đoạn đó.',
    z.object({ videoId, n: z.number().int().min(1).max(6), status: z.enum(['running', 'done', 'failed']), file: z.string().trim().max(500).optional(), flowTaskId: z.string().trim().max(120).optional(), note: z.string().trim().max(400).optional() }),
    async (ctx, a) => {
      const v = getVideo(ctx, a.videoId);
      let keyframe: string | null = null;
      if (a.status === 'done') {
        if (!a.file || !fs.existsSync(a.file)) throw new BwError('Cần file clip có thật trên máy khi status done.');
        keyframe = await extractKeyframe(a.file, path.join(videoDir(ctx, v.id), 'keyframes', `clip-${a.n}.jpg`));
      }
      const clips = [...v.clips.filter((c) => c.n !== a.n), { n: a.n, file: a.file ?? null, keyframe, status: a.status, flowTaskId: a.flowTaskId ?? null, note: a.note ?? '' }].sort((x, y) => x.n - y.n);
      return videoView(ctx, updateVideo(ctx, v.id, { clips, status: v.status === 'script' || v.status === 'brief' ? 'clips' : v.status }));
    }),

  tool('bluewind_assemble',
    'Phòng Bluewind: nối các clip đã xong thành phim final: cắt mỗi đoạn còn 9,5 s (bỏ đuôi chết), đưa về 720×1280 (clip ngang thì nền mờ, không kéo giãn), nối bằng concat + mã hoá lại; speed 1,05–1,11 (giữ cao độ) khi vượt 60 s hoặc nhịp lê thê. Cần đủ clip mọi cảnh. Có thể mất 20–90 s.',
    z.object({ videoId, speed: z.number().min(BW_SPEED_MIN).max(BW_SPEED_MAX).optional() }),
    async (ctx, a) => {
      const v = getVideo(ctx, a.videoId);
      if (!v.scenes.length) throw new BwError('Video chưa có kịch bản.');
      const scenes = [...v.scenes].sort((x, y) => x.n - y.n);
      const files: string[] = [];
      for (const s of scenes) {
        const c = v.clips.find((x) => x.n === s.n);
        if (!c || c.status !== 'done' || !c.file) throw new BwError(`Cảnh ${s.n} chưa có clip xong: tạo và bluewind_clip_report trước.`);
        files.push(c.file);
      }
      const out = await assembleFinal({ clips: files, lastClipSec: lastClipSec(scenes), speed: a.speed, outFile: path.join(videoDir(ctx, v.id), 'final.mp4') });
      const saved = updateVideo(ctx, v.id, { finalFile: out.file, status: 'edit', qc: null });
      return { finalFile: out.file, durationSec: out.durationSec, next: 'bluewind_qc rồi Read từng khung.', video: videoView(ctx, saved) };
    }),

  tool('bluewind_qc',
    'Phòng Bluewind: QC TRÊN CHÍNH FILE FINAL (bản có phụ đề nếu có, không thì final): thời lượng 40–60 s, 720×1280, có tiếng, H.264/AAC, âm lượng, đứng hình ≥ 0,8 s; trích khung ở đầu/giữa/cuối mỗi đoạn và các mốc nối. Máy không soi được hình: BẠN phải Read từng khung (giày đúng ảnh thật, không phụ đề cháy, nhân vật không đổi tóc/áo) rồi mới kết luận. Lỗi thì sửa đúng đoạn lỗi và dựng lại.',
    z.object({ videoId }),
    async (ctx, a) => {
      const v = getVideo(ctx, a.videoId);
      const file = v.captionedFile && fs.existsSync(v.captionedFile) ? v.captionedFile : v.finalFile;
      if (!file || !fs.existsSync(file)) throw new BwError('Chưa có file final: bluewind_assemble trước.');
      const report = await qcVideo({ file, outDir: path.join(videoDir(ctx, v.id), 'qc'), sceneStartSecs: sceneStarts(v.scenes) });
      updateVideo(ctx, v.id, { qc: report, status: 'qc' });
      return { ...report, next: report.ok ? 'Máy đo đạt. Read các khung trong frames để soi bằng mắt, rồi bluewind_video_update status done và giao.' : 'Có check chưa đạt: xem checks, sửa đúng đoạn lỗi rồi dựng lại.' };
    }),

  tool('bluewind_video_update',
    'Phòng Bluewind: cập nhật video: status (brief|script|clips|edit|qc|done|failed), note, finalFile/captionedFile (khi bạn tự dựng hoặc thêm phụ đề bằng công cụ khác; đường dẫn tuyệt đối có thật). Giao xong thì status done.',
    z.object({ videoId, status: bwVideoStatusSchema.optional(), note: z.string().trim().max(1000).optional(), finalFile: z.string().trim().max(500).nullable().optional(), captionedFile: z.string().trim().max(500).nullable().optional() }),
    (ctx, a) => {
      for (const f of [a.finalFile, a.captionedFile]) if (f && !fs.existsSync(f)) throw new BwError(`Không thấy file: ${f}`);
      const { videoId: id, ...patch } = a;
      return videoView(ctx, updateVideo(ctx, id, patch));
    }),
];
