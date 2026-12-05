// Dựng prompt cảnh: 7 khối đúng thứ tự, khoá sản phẩm không bị sửa chữ, keyframe, voice, giới hạn 3 reference.
import {
  BW_PROMPT_BODY_LOCK_EN,
  BW_PROMPT_FIRST_FRAME_EN,
  BW_PROMPT_FORMAT_EN,
  BW_PROMPT_NO_TEXT_EN,
  BW_VOICE_DIRECT_EN,
  BW_VOICE_NARRATION_EN,
  type BwProduct,
  type BwScene,
} from '@aios/shared';
import { describe, expect, it } from 'vitest';
import { BwError } from './errors.js';
import { buildScenePrompt, lockBlock } from './prompt.js';

const LOCK = 'Bluewind German Trainer women\'s retro sneaker, {{COLORWAY}}: perforated star, BN logo, caramel gum rubber outsole with round studs.';

function product(over: Partial<BwProduct> = {}): BwProduct {
  const photo = (file: string, role: 'hero' | 'profile' | 'top' | 'heel' | 'sole' | 'collage' | 'other') => ({ file, label: '', role });
  return {
    id: 'bwp_aaaaaaaaaaaa',
    slug: 'german-trainer',
    name: 'German Trainer',
    status: 'verified',
    priceVnd: 699000,
    sizeRange: '35-40',
    summaryVi: '',
    lockTemplateEn: LOCK,
    soleNoteVi: '',
    materialsVi: '',
    colors: [
      {
        id: 'be', name: 'Be', descriptionVi: '', colorwayEn: 'BEIGE colorway: off-white smooth upper, light grey-beige suede T-overlay',
        photos: [photo('be-profile.jpg', 'profile'), photo('be-hero.jpg', 'hero'), photo('be-top.jpg', 'top'), photo('be-heel.jpg', 'heel'), photo('be-sole.jpg', 'sole')],
      },
      { id: 'hong', name: 'Hồng', descriptionVi: '', colorwayEn: 'PINK colorway', photos: [photo('hong-hero.jpg', 'hero')] },
      { id: 'xam', name: 'Xám', descriptionVi: '', colorwayEn: '', photos: [] },
    ],
    allowedClaimsVi: [], bannedClaimsVi: [], limitsVi: [],
    policy: { sizeExchangeVi: '', warrantyVi: '', shippingVi: '' },
    sources: [], conflicts: [], notes: '',
    createdAt: '', updatedAt: '',
    photoPaths: {
      'be-profile.jpg': '/p/be-profile.jpg', 'be-hero.jpg': '/p/be-hero.jpg', 'be-top.jpg': '/p/be-top.jpg',
      'be-heel.jpg': '/p/be-heel.jpg', 'be-sole.jpg': '/p/be-sole.jpg', 'hong-hero.jpg': '/p/hong-hero.jpg',
    },
    ...over,
  };
}

const scene = (over: Partial<BwScene> = {}): BwScene => ({
  n: 1, durationSec: 10, line: 'Sáng đi làm, tối còn hẹn bạn. Hôm nay mình thử chỉ mang đúng một đôi German Trainer màu Be.',
  action: 'Full-body locked-off shot of a young Vietnamese office woman putting on the shoes.', note: '', ...over,
});

describe('lockBlock', () => {
  it('thế {{COLORWAY}} và giữ nguyên phần còn lại', () => {
    const b = lockBlock(product(), 'be');
    expect(b).toBe(LOCK.replace('{{COLORWAY}}', 'BEIGE colorway: off-white smooth upper, light grey-beige suede T-overlay'));
    expect(b).not.toContain('{{');
  });
  it('ném 400 khi thiếu màu / khoá rỗng / colorwayEn rỗng', () => {
    expect(() => lockBlock(product(), 'do')).toThrow(BwError);
    expect(() => lockBlock(product({ lockTemplateEn: '' }), 'be')).toThrow(/lockTemplateEn/);
    expect(() => lockBlock(product(), 'xam')).toThrow(/colorwayEn/);
    try { lockBlock(product(), 'do'); } catch (e) { expect((e as BwError).status).toBe(400); }
  });
});

describe('buildScenePrompt', () => {
  const base = { product: product(), colorId: 'be', voiceMode: 'direct' as const, totalScenes: 5 };

  it('đủ 7 khối theo đúng thứ tự', () => {
    const r = buildScenePrompt({ ...base, scene: scene(), sceneIndex: 0 });
    const idx = [
      r.prompt.indexOf('Full-body locked-off shot'),
      r.prompt.indexOf('BEIGE colorway'),
      r.prompt.indexOf(BW_PROMPT_FIRST_FRAME_EN),
      r.prompt.indexOf(BW_PROMPT_FORMAT_EN),
      r.prompt.indexOf(BW_PROMPT_NO_TEXT_EN),
      r.prompt.indexOf(BW_PROMPT_BODY_LOCK_EN),
      r.prompt.indexOf(BW_VOICE_DIRECT_EN),
    ];
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    expect(r.prompt.endsWith('đúng một đôi German Trainer màu Be.”')).toBe(true);
    expect(r.prompt).toContain(`${BW_VOICE_DIRECT_EN} “Sáng đi làm`);
  });

  it('lock block giữ nguyên văn trong prompt', () => {
    const r = buildScenePrompt({ ...base, scene: scene(), sceneIndex: 0 });
    expect(r.prompt).toContain(lockBlock(base.product, 'be'));
  });

  it('không lặp câu first frame nếu khoá sản phẩm đã chứa', () => {
    const p = product({ lockTemplateEn: `${LOCK} ${BW_PROMPT_FIRST_FRAME_EN}` });
    const r = buildScenePrompt({ ...base, product: p, scene: scene(), sceneIndex: 0 });
    expect(r.prompt.split(BW_PROMPT_FIRST_FRAME_EN).length - 1).toBe(1);
  });

  it('voice narration và bỏ khối voice khi thoại rỗng', () => {
    const n = buildScenePrompt({ ...base, voiceMode: 'narration', scene: scene(), sceneIndex: 0 });
    expect(n.prompt).toContain(BW_VOICE_NARRATION_EN);
    expect(n.prompt).not.toContain(BW_VOICE_DIRECT_EN);
    const e = buildScenePrompt({ ...base, scene: scene({ line: '' }), sceneIndex: 0 });
    expect(e.prompt).not.toContain('saying exactly');
    expect(e.prompt).not.toContain('says exactly');
    expect(e.notes.join(' ')).toMatch(/chưa có thoại/);
  });

  it('cảnh 1: first frame là ảnh hero thật, tối đa 3 reference', () => {
    const r = buildScenePrompt({ ...base, scene: scene(), sceneIndex: 0 });
    expect(r.firstFramePath).toBe('/p/be-hero.jpg');
    expect(r.referencePaths.length).toBe(3);
    expect(r.referencePaths[0]).toBe('/p/be-hero.jpg');
    expect(new Set(r.referencePaths).size).toBe(3);
  });

  it('photoRole của cảnh được ưu tiên', () => {
    const r = buildScenePrompt({ ...base, scene: scene({ photoRole: 'sole' }), sceneIndex: 0 });
    expect(r.firstFramePath).toBe('/p/be-sole.jpg');
  });

  it('cảnh 2 thiếu keyframe: firstFramePath null và có cảnh báo', () => {
    const r = buildScenePrompt({ ...base, scene: scene({ n: 2 }), sceneIndex: 1 });
    expect(r.firstFramePath).toBeNull();
    expect(r.notes.join('\n')).toContain('thiếu keyframe clip trước: trích khung cuối clip trước trước khi tạo clip này');
  });

  it('cảnh 2 có keyframe: dùng keyframe, kèm ảnh hero thật làm reference', () => {
    const r = buildScenePrompt({ ...base, scene: scene({ n: 2 }), sceneIndex: 1, prevKeyframePath: '/k/clip1.jpg' });
    expect(r.firstFramePath).toBe('/k/clip1.jpg');
    expect(r.referencePaths[0]).toBe('/p/be-hero.jpg');
    expect(r.referencePaths.length).toBeLessThanOrEqual(3);
    expect(r.notes.join('\n')).not.toContain('thiếu keyframe');
  });

  it('notes: soi giây 7–9, cảnh chốt dùng ảnh thật, thoại dài, action tiếng Việt', () => {
    const long = Array.from({ length: 45 }, (_, i) => `từ${i}`).join(' ');
    const r = buildScenePrompt({
      ...base, scene: scene({ n: 5, line: long, action: 'Cô gái bước ra cửa, máy quay toàn thân' }), sceneIndex: 4, prevKeyframePath: '/k/4.jpg',
    });
    const notes = r.notes.join('\n');
    expect(notes).toContain('giây 7–9');
    expect(notes).toContain('packshot');
    expect(notes).toMatch(/dài hơn 40 từ/);
    expect(notes).toContain('action đang là tiếng Việt: dịch sang tiếng Anh trước khi gửi Flow');
    // Vẫn chép nguyên action.
    expect(r.prompt).toContain('Cô gái bước ra cửa, máy quay toàn thân');
  });

  it('prompt không chứa tiếng Việt ngoài câu thoại', () => {
    const r = buildScenePrompt({ ...base, scene: scene(), sceneIndex: 0 });
    const withoutLine = r.prompt.replace(/“[^”]*”/, '');
    expect(/[àáảãạăâèéẻẽẹêìíỉĩịòóỏõọôơùúủũụưỳýỷỹỵđ]/i.test(withoutLine)).toBe(false);
  });
});
