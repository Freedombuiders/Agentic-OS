// Đội 8 bot của phòng Bluewind: tên, mô tả, SOUL (đọc từ souls/*.md), bối cảnh department, thư mục skill.
// SOUL = nội dung vai + khối hệ thống chung (_he-thong.md, bọc aios:begin/end he-thong). File .md nằm cạnh mã nguồn;
// bản build chạy từ dist/ không có chúng nên có đường lùi về apps/server/src (như skill storyboard-video).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BW_ROLE_LABEL, type BwRole } from '@aios/shared';
import { ROOT } from '../env.js';

export const BW_SKILL = 'bluewind-video';

const SRC_DIR = path.join(ROOT, 'apps', 'server', 'src', 'bluewind');

/** Đường dẫn tới file đi kèm (souls/..., skill/...): cạnh mã đang chạy nếu có, không thì trong src của repo. */
function asset(rel: string): string {
  const beside = fileURLToPath(new URL(`./${rel}`, import.meta.url));
  return existsSync(beside) ? beside : path.join(SRC_DIR, rel);
}

const read = (rel: string): string => readFileSync(asset(rel), 'utf8').trim();

/** Thư mục skill bluewind-video (SKILL.md). Luôn trỏ về src của repo như storyboard-video để bot đọc được file thật. */
export const bluewindSkillDir = (): string => path.join(SRC_DIR, 'skill');

export interface BwRosterEntry {
  title: string;
  /** Mô tả ngắn của bot (GenBot), ≤ 200 ký tự. */
  description: string;
  /** Việc của vai, hiện ở màn Đội bot và làm việc mặc định khi giao việc không ghi chú. */
  duty: string;
  /** Skill phòng cài cho bot này (nguồn: thư mục skill/ của phòng). */
  skillNames: string[];
  /** SOUL đầy đủ: nội dung vai + khối hệ thống chung. */
  soul(): string;
}

const entry = (role: BwRole, description: string, duty: string, skillNames: string[]): BwRosterEntry => ({
  title: BW_ROLE_LABEL[role],
  description,
  duty,
  skillNames,
  soul: () => `${read(`souls/${role}.md`)}\n\n${read('souls/_he-thong.md')}\n`,
});

export const BW_ROSTER: Record<BwRole, BwRosterEntry> = {
  'truong-phong': entry(
    'truong-phong',
    'Trưởng phòng Bluewind: lập kế hoạch tuần (concept x trụ x màu), duyệt bản cuối, báo cáo cho anh Hoàng.',
    'Lập kế hoạch nội dung tuần, duyệt video final, báo cáo kết quả.',
    [BW_SKILL],
  ),
  'kich-ban': entry(
    'kich-ban',
    'Viết kịch bản video 5 cảnh theo concept và caption Facebook, Reels, TikTok, Shopee từ cùng một kịch bản; tự kiểm luật thương hiệu.',
    'Viết kịch bản 5 cảnh và caption các kênh, kiểm luật bằng bluewind_lint.',
    [],
  ),
  'video-flow': entry(
    'video-flow',
    'Tạo clip video Google Flow cho Bluewind: prompt 7 khối, ảnh thật làm khung đầu, nối bằng keyframe, sửa đúng đoạn lỗi. Chỉ chạy sau khi anh duyệt kịch bản.',
    'Tạo 5 clip thô cho mỗi video bằng Flow (Bước 3 đến 5), xử lý lỗi từng đoạn.',
    [BW_SKILL],
  ),
  'dung-qc': entry(
    'dung-qc',
    'Dựng và QC video Bluewind: cắt 9,5 giây, nối, phụ đề ở khâu dựng, QC 3 lớp trên file final, chỉ giao bản final hoàn chỉnh.',
    'Ghép final, QC 3 lớp, đặt tên và giao file final (Bước 6 đến 8).',
    [BW_SKILL],
  ),
  facebook: entry(
    'facebook',
    'Soạn, đăng và lên lịch bài Page, Reels Facebook và Instagram sau khi anh duyệt; ghi vào vòng học; đo kết quả.',
    'Đăng và lên lịch bài Facebook, Reels, Instagram, ghi lại và đo kết quả.',
    [],
  ),
  cskh: entry(
    'cskh',
    'Trả lời inbox và comment Facebook trong phạm vi khoá sản phẩm (giá, size, màu, đổi size); nạp knowledge vault; còn lại chuyển người.',
    'Trả lời inbox và comment, nạp vault và saved replies, chuyển việc khó cho người.',
    [],
  ),
  ads: entry(
    'ads',
    'Theo dõi quảng cáo Meta hằng ngày, tìm quảng cáo mỏi hoặc đốt tiền, đề xuất tối ưu qua ads_propose, chuyển video thắng thành brief mới.',
    'Báo cáo quảng cáo hằng ngày, đề xuất tối ưu, gợi ý brief mới từ video thắng.',
    [],
  ),
  shopee: entry(
    'shopee',
    'Soạn bản nháp cho Shopee: tiêu đề, mô tả, bullet, trả lời đánh giá và chat, ý tưởng video ngắn. Chưa có API Shopee, người dán.',
    'Nháp tiêu đề, mô tả, trả lời đánh giá và chat Shopee; gợi ý kịch bản Shopee Video.',
    [],
  ),
};

/** Bối cảnh chung của department "bluewind" (GenBot PUT /api/section-context, tối đa 24 000 byte). */
export function bluewindSectionContext(): string {
  return `${read('souls/_section-context.md')}\n`;
}
