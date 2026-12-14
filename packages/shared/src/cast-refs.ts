// Chọn ảnh tham chiếu cho một cảnh từ bộ ảnh nhân vật + bối cảnh (hàm thuần, có test).
// Google Flow (Nano Banana 3, video) nhận tối đa 3 ảnh tham chiếu nên phải chọn đúng ảnh có ích nhất:
// luôn có ảnh chuẩn (front) của từng người, thêm ảnh góc hợp với khung hình, thêm ảnh bối cảnh nếu còn chỗ.
// Cảnh từ 3 người trở lên vượt 3 ảnh: chuyển sang ChatGPT image_gen (nhận nhiều ảnh hơn).
import type { CastImage, CastImageRole } from './cast.js';

/** Flow nhận tối đa 3 ảnh tham chiếu mỗi lần. */
export const FLOW_MAX_REFERENCES = 3;

export type ShotKind = 'close' | 'profile' | 'full' | 'medium';

/** Đoán loại khung từ chữ tả cảnh (tiếng Anh hoặc tiếng Việt). Không rõ thì coi là trung cảnh. */
export function shotKindOf(text: string): ShotKind {
  const t = text.toLowerCase();
  if (/\bprofile\b|side view|from the side|góc nghiêng|nghiêng mặt/.test(t)) return 'profile';
  if (/full[- ]?body|full[- ]?length|wide shot|long shot|head to toe|walking|walks|toàn thân|cảnh rộng|đi bộ|đang đi/.test(t)) return 'full';
  if (/close[- ]?up|\bcu\b|\becu\b|headshot|face fills|cận mặt|cận cảnh/.test(t)) return 'close';
  return 'medium';
}

/** Vai ảnh thứ hai (sau front) hợp với từng loại khung. */
const SECOND: Record<ShotKind, CastImageRole> = { close: 'three_quarter', profile: 'profile', full: 'full_body', medium: 'three_quarter' };

export interface RefPerson {
  name: string;
  images: Pick<CastImage, 'role' | 'outfit' | 'status' | 'path' | 'createdAt'>[];
  /** Bộ đồ trong cảnh (khớp tên ảnh outfit đã lưu thì dùng ảnh đó). */
  outfit?: string;
}

export interface RefPick {
  /** Ảnh theo thứ tự gửi đi ("reference image 1, 2, 3"). */
  images: string[];
  /** Ảnh nào là gì (tiếng Anh, chép vào prompt): "Ngọc Anh, front view". */
  labels: string[];
  /** Model nên dùng: Flow khi vừa 3 ảnh, ChatGPT khi cần nhiều hơn. */
  engine: 'nano-banana-3' | 'chatgpt';
  /** Người không có ảnh nào đã duyệt (phải tả bằng look). */
  missing: string[];
}

/** Ảnh mới nhất đã duyệt của một vai. */
export function approvedOf(images: RefPerson['images'], role: CastImageRole, outfit?: string): string | null {
  const want = outfit?.trim().toLowerCase();
  const hit = images
    .filter((i) => i.status === 'approved' && i.path && i.role === role && (role !== 'outfit' || !want || i.outfit.trim().toLowerCase() === want))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return hit?.path ?? null;
}

/**
 * Chọn ảnh tham chiếu cho một cảnh.
 * - 1 người: front + ảnh góc hợp khung (hoặc ảnh bộ đồ đã lưu) + bối cảnh.
 * - 2 người: front từng người + bối cảnh.
 * - 3+ người: front từng người + bối cảnh, engine chatgpt.
 */
export function pickRefs(people: RefPerson[], shot: string | ShotKind, locationImage?: string | null, max = FLOW_MAX_REFERENCES): RefPick {
  const kind: ShotKind = shot === 'close' || shot === 'profile' || shot === 'full' || shot === 'medium' ? shot : shotKindOf(shot);
  const images: string[] = [];
  const labels: string[] = [];
  const missing: string[] = [];
  const add = (p: string | null, label: string) => {
    if (p && !images.includes(p)) {
      images.push(p);
      labels.push(label);
    }
  };
  const fronts = people.map((p) => ({ p, front: approvedOf(p.images, 'front') }));
  for (const { p, front } of fronts) {
    if (!front) missing.push(p.name);
    add(front, `${p.name}, front view`);
  }
  const engine: RefPick['engine'] = images.length + (locationImage ? 1 : 0) > max ? 'chatgpt' : 'nano-banana-3';
  if (people.length === 1 && fronts[0]?.front) {
    const p = people[0]!;
    const outfitImg = p.outfit ? approvedOf(p.images, 'outfit', p.outfit) : null;
    const second = outfitImg ?? approvedOf(p.images, SECOND[kind]) ?? (kind === 'full' ? null : approvedOf(p.images, 'neutral'));
    if (images.length < max - (locationImage ? 1 : 0)) add(second, `${p.name}, ${outfitImg ? `wearing ${p.outfit}` : SECOND[kind].replace('_', ' ') + ' view'}`);
  }
  if (locationImage && (engine === 'chatgpt' || images.length < max)) add(locationImage, 'the location (empty, no people)');
  return { images: engine === 'chatgpt' ? images : images.slice(0, max), labels: engine === 'chatgpt' ? labels : labels.slice(0, max), engine, missing };
}

/** Câu đưa vào prompt: ảnh nào là ai, và luật không tả lại khuôn mặt. */
export function refsPromptLine(pick: Pick<RefPick, 'labels'>): string {
  if (!pick.labels.length) return '';
  const parts = pick.labels.map((l, i) => `reference image ${i + 1} = ${l}`);
  return `References: ${parts.join('; ')}. People must look exactly like their reference images (same face, hair, skin, build); do not redesign them.`;
}
