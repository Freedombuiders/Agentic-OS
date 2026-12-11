// Nội dung kane_guide: vòng 6 bước, đường dẫn skill, luật giọng của brand và ngưỡng điểm. Bot gọi đầu tiên khi nhận việc Kane.
import { KANE_BRAIN_DIR, KANE_RESEARCH_SKILLS, KANE_REVIEW_SKILLS, KANE_WRITING_SKILLS, type BrandStyle } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { DEFAULT_FOLDER_ID } from '../brain/folders.js';
import { learnFolder } from '../mcp/settings.js';
import { workspace } from '../marketing/workspace/store.js';
import { getJob } from './jobs.js';
import { skillPath } from './messages.js';
import { seedKaneSkills } from './skills.js';
import { getKaneSettings, findFormat } from './store.js';

export const LOOP = [
  '0. Nền móng thương hiệu: giọng và luật content nằm ở brand.style (Marketing › Thương hiệu & nhân vật).',
  '1. Dream 100: quét kênh, bắt video vượt mức nền.',
  '2. Format: thư viện format (confirmed ≥5 lần lặp / watching 2-4 / trend), bảng Gold-Silver-Bronze, giả thuyết H1, H2…',
  '3. Ý tưởng: EOV (cảm xúc chủ đích), góc generalist (money/time/status/fear/curiosity), câu chốt, hạng 1-5 (1 mạnh nhất), format, giả thuyết.',
  '4. Sản xuất: working → review → approved → published → ranked. Bot viết, bot Kiểm duyệt chấm 8 yếu tố, chủ duyệt (trừ khi tự đăng đủ điều kiện).',
  '5. Đăng & đo: mỗi KÊNH một URL (kane_publication_set với channelId), số đo 24h/72h/7 ngày; 7 ngày xếp hạng Gold/Silver/Bronze theo mức nền của chính kênh và học.',
];

export async function kaneGuide(ctx: ServerContext, jobId?: string) {
  await seedKaneSkills(ctx);
  const settings = getKaneSettings(ctx);
  const job = jobId ? await getJob(ctx, jobId) : null;
  let brand: { id: string; name: string; style: BrandStyle } | null = null;
  let note: string | null = null;
  const brandId = job?.brandId;
  try {
    const w = await workspace(ctx);
    const b = brandId ? w.catalog.brands.find((x) => x.id === brandId) : null;
    if (b) brand = { id: b.id, name: b.name, style: b.style };
    else if (brandId) note = `Không thấy brand "${brandId}" trong Brain: dừng và báo chủ bằng kane_job_update {waitingFor}, không tự chọn brand khác.`;
    else if (job) note = 'Việc chưa gắn brand: dừng và báo chủ bằng kane_job_update {waitingFor}, không tự chọn brand.';
  } catch {
    note = 'Chưa đọc được hồ sơ thương hiệu trong Brain: nhắc chủ thiết lập ở Marketing › Thương hiệu & nhân vật.';
  }
  const format = job?.formatId ? await findFormat(ctx, job.formatId) : null;
  return {
    loop: LOOP,
    brainFolder: learnFolder(ctx) || DEFAULT_FOLDER_ID,
    skills: {
      dir: KANE_BRAIN_DIR,
      pipeline: `${KANE_BRAIN_DIR}/pipeline.md`,
      writing: KANE_WRITING_SKILLS.map(skillPath),
      review: KANE_REVIEW_SKILLS.map(skillPath),
      research: KANE_RESEARCH_SKILLS.map(skillPath),
      forThisJob: job ? skillPath(job.skill) : null,
    },
    thresholds: { reviewMinScore: settings.reviewMinScore, maxRewrites: settings.maxRewrites, autoPublish: settings.autoPublish, autoMinScore: settings.autoMinScore, publishTime: settings.publishTime },
    brand,
    format: format ? { id: format.id, name: format.name, status: format.status, baselineViews: format.baselineViews, goldThreshold: format.goldThreshold } : null,
    rules: [
      'Bot không tự đăng bài ngoài việc kane-publish, không tự duyệt: chỉ báo bằng kane_job_update / kane_variant_set / kane_publication_set. Gói bối cảnh của việc: job_bundle_get.',
      'Tuân brand.style: xưng hô (address), năng lượng (energy), mix Cảm xúc/Dữ kiện/Vui, blockValues, blockAutocratic (CTA không ra lệnh), ctaStyle, keepEnglish, lastDabs, avoid.',
      'Tránh 4 lỗi kéo xuống của Kane: thương hiệu quá đà, làm quá kỹ, ảnh/video stock, thẩm mỹ rập khuôn.',
    ],
    ...(note ? { note } : {}),
  };
}
