// Công cụ MCP "aios" cho thư viện nhân vật: bot đọc nhân vật chủ đã duyệt (ảnh + giọng) và lưu nhân vật mới. Không tạo trên Flow.
import { z } from 'zod';
import { CAST_IMAGE_ENGINES, CAST_IMAGE_ROLES, CAST_STUDIO_RATIOS, castFlowSyncSchema, castInputSchema, pickRefs, refsPromptLine, studioLocationInputSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { CAST_HOW_TO, castForBot, createCast, findCast, importCastImage, listCast, syncCastFlow, updateCast } from './service.js';
import { addPackImage, generatePack } from './pack.js';
import { judgeClip, judgeFace, judgeThreshold } from './judge.js';
import { createLocation, findLocationSafe, getLocation, listLocations, locationForBot, locationImageFor, setLocationImage, updateLocation } from './locations.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, a: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

export const CAST_TOOLS: Tool[] = [
  tool('cast_list',
    'Thư viện nhân vật / KOL AI (module KOL AI): nhân vật dùng lại giữa các video AI do chủ tạo và duyệt trong Founder OS. Mỗi nhân vật có ảnh tham chiếu (image = đường dẫn trên máy), ngoại hình tiếng Anh (look), giọng Flow (voice.base + voice.style) và voiceBlock chép thẳng vào prompt. Gọi TRƯỚC khi viết cảnh có người, rồi làm theo howTo (không tạo nhân vật trên Google Flow). query lọc theo tên/vai/ghi chú.',
    z.object({ query: z.string().max(60).optional().describe('Vd "con gái", "bố", "Ngọc Anh"') }),
    async (ctx, a) => {
      const q = a.query?.trim().toLowerCase();
      const items = (await listCast(ctx)).filter((c) => !q || `${c.name} ${c.role} ${c.notes} ${c.personality}`.toLowerCase().includes(q));
      return { characters: items.map((c) => castForBot(c)), howTo: CAST_HOW_TO };
    }),

  tool('cast_save',
    'Lưu nhân vật mới vào thư viện (hoặc sửa nhân vật có sẵn cùng tên) khi chủ duyệt một nhân vật bot vừa thiết kế: tên, vai, ngoại hình tiếng Anh, tính cách, giọng gốc Flow + mô tả giọng tiếng Anh, và image = đường dẫn tuyệt đối ảnh tham chiếu (ảnh Codex vẽ…). Chỉ lưu khi chủ đồng ý dùng lại nhân vật đó.',
    castInputSchema.partial().extend({
      name: z.string().trim().min(1).max(60),
      image: z.string().optional().describe('Đường dẫn tuyệt đối tới ảnh JPG/PNG/WEBP (ảnh chuẩn, front)'),
      images: z.array(z.object({ role: z.enum(CAST_IMAGE_ROLES), path: z.string(), outfit: z.string().max(200).optional() })).max(12).optional()
        .describe('Thêm ảnh vào bộ ảnh theo vai (chờ chủ duyệt ở mục KOL AI).'),
    }),
    async (ctx, a) => {
      const { image, images, ...fields } = a;
      let found: Awaited<ReturnType<typeof findCast>> | null = null;
      try { found = await findCast(ctx, a.name); } catch { found = null; }
      let c = found ? await updateCast(ctx, found.id, fields) : await createCast(ctx, fields);
      if (image) c = await importCastImage(ctx, c.id, image);
      for (const im of images ?? []) await addPackImage(ctx, c.id, im.role, im.path, { source: 'upload', status: 'draft', outfit: im.outfit });
      if (images?.length) c = await findCast(ctx, c.id);
      return { saved: found ? 'updated' : 'created', character: castForBot(c) };
    }),

  tool('cast_refs',
    'Chọn ảnh tham chiếu cho MỘT cảnh từ bộ ảnh đã duyệt của nhân vật (+ ảnh bối cảnh). Flow (Nano Banana 3 / video) nhận tối đa 3 ảnh: front từng người + góc hợp khung (3/4, nghiêng, toàn thân, bộ đồ) + bối cảnh. Trả images (đưa vào reference_images theo đúng thứ tự), refsLine (chép vào prompt), engine (nano-banana-3, hoặc chatgpt khi cảnh ≥ 3 người vượt 3 ảnh) và missing (người chưa có ảnh: tả bằng look).',
    z.object({
      characters: z.array(z.string()).min(1).max(6).describe('Tên hoặc mã ch_… của người có mặt trong cảnh'),
      shot: z.string().max(300).describe('Khung hình/hành động, vd "close-up", "full body walking", "side profile"'),
      outfits: z.record(z.string(), z.string()).optional().describe('Bộ đồ theo tên nhân vật, khớp ảnh outfit đã lưu thì dùng ảnh đó'),
      location: z.string().max(60).optional().describe('Tên hoặc mã loc_… trong thư viện bối cảnh'),
      ratio: z.enum(['9:16', '16:9']).default('9:16'),
    }),
    async (ctx, a) => {
      const people = [];
      for (const n of a.characters) {
        const c = await findCast(ctx, n);
        people.push({ name: c.name, images: c.images, outfit: a.outfits?.[c.name] ?? a.outfits?.[n] });
      }
      const loc = a.location ? await getLocation(ctx, a.location) : null;
      const pick = pickRefs(people, a.shot, loc ? locationImageFor(loc, a.ratio) : null);
      return { ...pick, refsLine: refsPromptLine(pick), location: loc ? locationForBot(loc) : null };
    }),

  tool('cast_judge',
    'Chấm độ giống khuôn mặt (ChatGPT so với bộ ảnh chuẩn của nhân vật): ảnh (png/jpg) hoặc clip (mp4, chấm 3 khung đầu/giữa/cuối, lấy điểm thấp nhất). Trả score 0–10, pass (theo ngưỡng chủ đặt), issues (điểm khác, đưa vào prompt khi tạo lại). Dùng cho ảnh khung đầu trước khi đưa chủ duyệt; dưới ngưỡng thì tạo lại tối đa 2 lần.',
    z.object({ character: z.string().max(60), file: z.string().describe('Đường dẫn tuyệt đối ảnh hoặc clip') }),
    async (ctx, a) => {
      const c = await findCast(ctx, a.character);
      const refs = [c.imagePath, c.images.find((i) => i.role === 'three_quarter' && i.status === 'approved' && i.path)?.path].filter((f): f is string => !!f);
      const threshold = judgeThreshold(ctx);
      const v = /\.(mp4|mov|webm)$/i.test(a.file) ? await judgeClip(ctx, refs, a.file, c.name) : await judgeFace(ctx, refs, a.file, c.name);
      return { ...v, threshold, pass: v.samePerson && v.score >= threshold };
    }),

  tool('cast_studio_generate',
    'Tạo ảnh KOL ngay trong chat khi chủ yêu cầu. Dùng tên chính xác hoặc id từ cast_list/ref_resolve. Tự dùng ảnh nhận diện đã duyệt và lưu kết quả riêng. Gọi một lần rồi theo dõi bằng cast_studio_status.',
    z.object({
      character: z.string().trim().min(1).max(60),
      prompt: z.string().trim().min(1).max(2500).describe('Mô tả tự nhiên Việt/Anh, có thể phối trang phục, biểu cảm, kiểu tóc, bối cảnh, dáng, look điện ảnh, hiệu ứng và máy ảnh.'),
      engine: z.enum(CAST_IMAGE_ENGINES).optional(),
      aspect: z.enum(CAST_STUDIO_RATIOS).default('3:4'),
      count: z.number().int().min(1).max(4).default(1),
      composition: z.string().min(1).max(1024).optional().describe('Đường dẫn ảnh mẫu đã tải lên qua /api/studio/uploads?type=image, chỉ lấy bố cục, dáng và ánh sáng.'),
    }),
    async (ctx, { character, ...options }) => {
      const c = await findCast(ctx, character);
      const { images, done } = await generatePack(ctx, c, { ...options, roles: ['studio'] });
      done.catch(e => ctx.log('cast studio: ' + String(e)));
      return { character: c.id, ids: images.map(i => i.id), howTo: 'Gọi cast_studio_status với character và ids vừa trả về đến khi done. Gửi file kết quả vào chat.' };
    }),

  tool('cast_studio_status',
    'Đợi tối đa 15 giây cho lượt tạo ảnh KOL. Nếu done=false, gọi lại với cùng ids. Khi xong, trả ảnh bằng file trong chat và báo lỗi từng ảnh nếu có.',
    z.object({
      character: z.string().trim().min(1).max(60),
      ids: z.array(z.string().min(1).max(60)).min(1).max(4),
      waitSeconds: z.number().int().min(0).max(15).default(15),
    }),
    async (ctx, { character, ids, waitSeconds }) => {
      const deadline = Date.now() + waitSeconds * 1000;
      for (;;) {
        const c = await findCast(ctx, character);
        const images = ids.map(id => {
          const i = c.images.find(row => row.id === id && row.role === 'studio');
          if (!i) throw new Error('Không tìm thấy ảnh Studio ' + id + ' của ' + c.name);
          if (i.status === 'generating') return { id, status: 'generating' };
          if (i.status === 'failed' || !i.path) return { id, status: 'failed', error: i.note || 'Không tìm thấy tệp ảnh.' };
          return { id, status: 'ready', file: i.path, url: `/api/cast/${c.id}/images/${id}/file` };
        });
        const done = images.every(i => i.status !== 'generating');
        if (done || Date.now() >= deadline) return { character: c.id, done, images };
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }),

  tool('cast_pack_generate',
    'Sinh thêm ảnh cho bộ ảnh nhân vật (chạy nền, máy tự chấm, chủ duyệt ở mục KOL AI). roles: front, three_quarter, profile, full_body, smile, neutral, outfit. Vai khác front cần ảnh front đã duyệt. engine: chatgpt (mặc định theo cài đặt) hoặc nano-banana-3. Chỉ gọi khi chủ yêu cầu hoặc nhân vật thiếu góc cần cho cảnh.',
    z.object({ character: z.string().max(60), roles: z.array(z.enum(CAST_IMAGE_ROLES)).min(1).max(7), engine: z.enum(CAST_IMAGE_ENGINES).optional(), outfit: z.string().max(200).optional(), note: z.string().max(500).optional() }),
    async (ctx, a) => {
      const c = await findCast(ctx, a.character);
      const { images, done } = await generatePack(ctx, c, { roles: a.roles, engine: a.engine, outfit: a.outfit, note: a.note });
      done.catch((e) => ctx.log(`cast pack: ${e instanceof Error ? e.message : String(e)}`));
      return { queued: images.map((i) => ({ id: i.id, role: i.role })), howTo: 'Ảnh tạo lần lượt (ChatGPT 1–3 phút/ảnh, Flow có nghỉ giữa các lần). Xem lại bằng cast_list; chủ duyệt ở mục KOL AI.' };
    }),

  tool('cast_flow_sync',
    'Tạo dự án Google Flow riêng cho một nhân vật (1 nhân vật ↔ 1 project Flow) và đăng ký nhân vật + giọng cố định (asset:<tên>) vào project đó. Dùng khi cần đồng bộ nhân vật & giọng chuẩn lên Flow.',
    castFlowSyncSchema.extend({ character: z.string().min(1).max(60).describe('Tên hoặc mã ch_… của nhân vật') }),
    async (ctx, a) => {
      const { character, ...opts } = a;
      const c = await findCast(ctx, character);
      const synced = await syncCastFlow(ctx, c.id, opts);
      return { character: castForBot(synced) };
    }),

  tool('location_list',
    'Thư viện bối cảnh (Video Studio › Locations): nơi chốn dùng lại giữa các video, mỗi nơi có mô tả tiếng Anh, ánh sáng, bảng màu và ảnh cảnh rộng không người đã duyệt (theo tỉ lệ). Dùng ảnh làm tham chiếu (qua cast_refs location) và chép nguyên câu ánh sáng + bảng màu vào mọi cảnh cùng nơi; chỉ đổi góc máy và hành động.',
    z.object({ query: z.string().max(60).optional() }),
    async (ctx, a) => {
      const q = a.query?.trim().toLowerCase();
      return { locations: (await listLocations(ctx)).filter((l) => !q || `${l.name} ${l.description} ${l.notes}`.toLowerCase().includes(q)).map(locationForBot) };
    }),

  tool('location_save',
    'Lưu bối cảnh mới (hoặc sửa bối cảnh cùng tên) khi chủ duyệt: name, description (tiếng Anh), lighting, palette, notes, image = ảnh cảnh rộng không người (đường dẫn tuyệt đối) kèm ratio.',
    studioLocationInputSchema.partial().extend({ name: z.string().trim().min(1).max(60), image: z.string().optional(), ratio: z.enum(['9:16', '16:9']).default('9:16') }),
    async (ctx, a) => {
      const { image, ratio, ...fields } = a;
      const found = await findLocationSafe(ctx, a.name);
      let l = found ? await updateLocation(ctx, found.id, fields) : await createLocation(ctx, fields);
      if (image) l = await setLocationImage(ctx, l.id, ratio, image, 'approved');
      return { saved: found ? 'updated' : 'created', location: locationForBot(l) };
    }),
];
