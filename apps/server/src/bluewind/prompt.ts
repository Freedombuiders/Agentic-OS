// Dựng prompt Flow cho từng cảnh theo playbook Bluewind, Bước 3: 7 khối, tiếng Anh, chép nguyên văn từ hằng số.
// Logic thuần: không đụng DB hay HTTP.
import {
  BW_PROMPT_BODY_LOCK_EN,
  BW_PROMPT_FIRST_FRAME_EN,
  BW_PROMPT_FORMAT_EN,
  BW_PROMPT_NO_TEXT_EN,
  BW_VOICE_DIRECT_EN,
  BW_VOICE_NARRATION_EN,
  type BwColor,
  type BwPhoto,
  type BwPhotoRole,
  type BwProduct,
  type BwScene,
  type BwVoiceMode,
} from '@aios/shared';
import { BwError } from './errors.js';

/** Flow chỉ nhận tối đa 3 ảnh tham chiếu mỗi lượt. */
const MAX_REFERENCES = 3;
/** Thoại dài hơn ngưỡng này thì voice dễ mất chữ (playbook: 20–30 từ là đẹp). */
const MAX_LINE_WORDS = 40;
/** Thứ tự ưu tiên ảnh làm khung đầu khi cảnh không chỉ định vai ảnh. */
const FIRST_FRAME_ROLES: BwPhotoRole[] = ['hero', 'collage', 'lifestyle'];
/** Thứ tự ưu tiên khi bổ sung ảnh tham chiếu. */
const REFERENCE_ROLES: BwPhotoRole[] = ['hero', 'profile', 'top', 'heel', 'sole', 'macro', 'collage', 'lifestyle', 'other'];

const VI_DIACRITIC = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

const COLORWAY_TOKEN = '{{COLORWAY}}';

/** Khối PRODUCT LOCK: lockTemplateEn với {{COLORWAY}} thế bằng colorwayEn của màu. Không sửa chữ nào khác. */
export function lockBlock(product: BwProduct, colorId: string): string {
  const template = (product.lockTemplateEn ?? '').trim();
  if (!template) {
    throw new BwError(
      `Sản phẩm "${product.name}" chưa có khoá sản phẩm (lockTemplateEn): bổ sung khối PRODUCT LOCK tiếng Anh, có chỗ {{COLORWAY}}, rồi mới dựng prompt.`,
      400,
    );
  }
  const color = product.colors.find((c) => c.id === colorId);
  if (!color) {
    const have = product.colors.map((c) => c.id).join(', ') || '(chưa có màu nào)';
    throw new BwError(`Sản phẩm "${product.name}" không có màu "${colorId}". Màu hiện có: ${have}. Thêm màu này vào khoá sản phẩm hoặc chọn màu khác.`, 400);
  }
  const colorway = (color.colorwayEn ?? '').trim();
  if (!colorway) {
    throw new BwError(
      `Màu "${color.name}" (${color.id}) của "${product.name}" chưa có mô tả tiếng Anh (colorwayEn): bổ sung để thế vào {{COLORWAY}} trong khoá sản phẩm.`,
      400,
    );
  }
  return template.split(COLORWAY_TOKEN).join(colorway);
}

/** Tìm đường dẫn thật của ảnh trong product.photoPaths (khoá thường là tên file; thử thêm vài dạng khác cho chắc). */
function resolvePhotoPath(product: BwProduct, color: BwColor, photo: BwPhoto): string | null {
  const paths = product.photoPaths ?? {};
  const direct = [photo.file, `${color.id}/${photo.file}`, `${product.slug}/${photo.file}`, `${product.id}/${photo.file}`];
  for (const k of direct) if (paths[k]) return paths[k];
  const suffix = `/${photo.file}`;
  for (const [k, v] of Object.entries(paths)) if (k.endsWith(suffix) && v) return v;
  for (const v of Object.values(paths)) if (v && v.endsWith(suffix)) return v;
  return null;
}

interface ResolvedPhoto { role: BwPhotoRole; path: string }

function colorPhotos(product: BwProduct, color: BwColor | undefined): ResolvedPhoto[] {
  if (!color) return [];
  const out: ResolvedPhoto[] = [];
  for (const p of color.photos) {
    const path = resolvePhotoPath(product, color, p);
    if (path) out.push({ role: p.role, path });
  }
  return out;
}

const pickByRoles = (photos: ResolvedPhoto[], roles: BwPhotoRole[]): ResolvedPhoto | null => {
  for (const r of roles) {
    const hit = photos.find((p) => p.role === r);
    if (hit) return hit;
  }
  return photos[0] ?? null;
};

const wordCount = (s: string): number => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Thêm dấu chấm cuối nếu khối chưa kết thúc bằng dấu câu, để các khối nối bằng khoảng trắng vẫn tách câu. */
const endSentence = (s: string): string => (/[.!?…”"']$/.test(s) ? s : `${s}.`);

export interface BuildScenePromptInput {
  product: BwProduct;
  colorId: string;
  voiceMode: BwVoiceMode;
  scene: BwScene;
  /** 0-based. */
  sceneIndex: number;
  totalScenes: number;
  prevKeyframePath?: string | null;
}
export interface BuiltScenePrompt {
  prompt: string;
  firstFramePath: string | null;
  referencePaths: string[];
  notes: string[];
}

/** Ghép 7 khối theo thứ tự playbook Bước 3 (tất cả tiếng Anh, trừ câu thoại tiếng Việt trong ngoặc kép). */
export function buildScenePrompt(input: BuildScenePromptInput): BuiltScenePrompt {
  const { product, colorId, voiceMode, scene, sceneIndex, totalScenes } = input;
  const notes: string[] = [];
  const label = `Cảnh ${sceneIndex + 1}`;

  const lock = lockBlock(product, colorId);
  const color = product.colors.find((c) => c.id === colorId);
  const photos = colorPhotos(product, color);

  const blocks: string[] = [];
  // (1) Hành động & góc máy
  const action = (scene.action ?? '').replace(/\s+/g, ' ').trim();
  if (action) {
    blocks.push(endSentence(action));
    if (VI_DIACRITIC.test(action)) notes.push(`${label}: action đang là tiếng Việt: dịch sang tiếng Anh trước khi gửi Flow.`);
  } else {
    notes.push(`${label}: chưa có action (hành động và góc máy): prompt đang thiếu khối 1, bổ sung trước khi gửi Flow.`);
  }
  // (2) PRODUCT LOCK
  blocks.push(lock);
  // (3) First frame (bỏ nếu khoá sản phẩm đã chứa nguyên câu này)
  if (!lock.includes(BW_PROMPT_FIRST_FRAME_EN)) blocks.push(BW_PROMPT_FIRST_FRAME_EN);
  // (4) Định dạng & tông hình, (5) cấm chữ, (6) khoá tỷ lệ cơ thể
  blocks.push(BW_PROMPT_FORMAT_EN, BW_PROMPT_NO_TEXT_EN, BW_PROMPT_BODY_LOCK_EN);
  // (7) Voice + thoại
  const line = (scene.line ?? '').replace(/\s+/g, ' ').trim();
  if (line) {
    const head = voiceMode === 'narration' ? BW_VOICE_NARRATION_EN : BW_VOICE_DIRECT_EN;
    blocks.push(`${head} “${line}”`);
    if (wordCount(line) > MAX_LINE_WORDS) {
      notes.push(`${label}: thoại ${wordCount(line)} từ, dài hơn ${MAX_LINE_WORDS} từ: voice dễ bị mất chữ trong 10 giây, rút gọn lại.`);
    }
  } else {
    notes.push(`${label}: chưa có thoại nên bỏ khối voice (khối 7); clip sẽ không có lời nói.`);
  }

  // Ảnh khung đầu + ảnh tham chiếu
  let firstFramePath: string | null = null;
  const referencePaths: string[] = [];
  const pushRef = (p: string | null | undefined) => {
    if (p && !referencePaths.includes(p) && referencePaths.length < MAX_REFERENCES) referencePaths.push(p);
  };

  if (photos.length === 0) {
    notes.push(`${label}: màu "${color?.name ?? colorId}" chưa có ảnh thật nào gắn đường dẫn: thêm ảnh brand thật của màu này (Flow cần ảnh làm first frame).`);
  }

  if (sceneIndex === 0) {
    const roles = scene.photoRole ? [scene.photoRole, ...FIRST_FRAME_ROLES] : FIRST_FRAME_ROLES;
    const first = pickByRoles(photos, roles);
    firstFramePath = first?.path ?? null;
    pushRef(firstFramePath);
  } else {
    const prev = input.prevKeyframePath?.trim() || null;
    if (prev) {
      firstFramePath = prev;
    } else {
      firstFramePath = null;
      notes.push(`${label}: thiếu keyframe clip trước: trích khung cuối clip trước trước khi tạo clip này.`);
    }
    // Kèm ảnh thật của sản phẩm để giữ giày đúng 100%.
    pushRef(pickByRoles(photos, ['hero', ...REFERENCE_ROLES])?.path);
  }
  for (const r of REFERENCE_ROLES) {
    for (const p of photos.filter((x) => x.role === r)) pushRef(p.path);
  }

  notes.push(`${label}: soi khung giây 7–9 của clip trả về (tóc, áo, mặt, giày không được trôi).`);
  if (sceneIndex === totalScenes - 1) {
    notes.push(`${label} là cảnh chốt: dùng thẳng ảnh thật làm packshot, không để AI vẽ lại giày.`);
  }

  return { prompt: blocks.join(' '), firstFramePath, referencePaths, notes };
}
