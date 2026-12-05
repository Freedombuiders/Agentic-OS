// Giọng custom cho nhân vật Flow: giọng gốc + prompt cách nói, lưu ở bảng settings (khoá flow.voice_presets).
// Chưa lưu lần nào thì dùng bộ mẫu FLOW_DEFAULT_VOICE_PRESETS.
import { FLOW_BASE_VOICES, FLOW_DEFAULT_VOICE_PRESETS, flowVoicePresetsSchema, type FlowVoicePreset } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { FlowError } from './engine.js';

const KEY = 'flow.voice_presets';

export function getVoicePresets(ctx: ServerContext): FlowVoicePreset[] {
  const row = ctx.db.prepare('SELECT value FROM settings WHERE key=?').get(KEY) as { value: string } | undefined;
  if (!row) return FLOW_DEFAULT_VOICE_PRESETS.map((p) => ({ ...p }));
  const parsed = flowVoicePresetsSchema.safeParse({ presets: JSON.parse(row.value) });
  return parsed.success ? parsed.data.presets : FLOW_DEFAULT_VOICE_PRESETS.map((p) => ({ ...p }));
}

export function saveVoicePresets(ctx: ServerContext, body: unknown): FlowVoicePreset[] {
  const parsed = flowVoicePresetsSchema.safeParse(body);
  if (!parsed.success) throw new FlowError(parsed.error.issues[0]?.message ?? 'Danh sách giọng không hợp lệ.');
  const ids = new Set<string>();
  for (const p of parsed.data.presets) {
    if (ids.has(p.id)) throw new FlowError(`Trùng mã giọng "${p.id}".`);
    ids.add(p.id);
  }
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(KEY, JSON.stringify(parsed.data.presets));
  return parsed.data.presets;
}

export function resetVoicePresets(ctx: ServerContext): FlowVoicePreset[] {
  ctx.db.prepare('DELETE FROM settings WHERE key=?').run(KEY);
  return getVoicePresets(ctx);
}

/** Bảng giọng cho bot: giọng gốc + giọng custom, kèm cách dùng với công cụ MCP "flow". Tìm theo tên/nhóm/prompt nếu có query. */
export function voiceGuide(ctx: ServerContext, query?: string) {
  const q = query?.trim().toLowerCase();
  const base = new Map(FLOW_BASE_VOICES.map((v) => [v.name, v]));
  const presets = getVoicePresets(ctx)
    .filter((p) => !q || `${p.name} ${p.group} ${p.prompt} ${p.base}`.toLowerCase().includes(q))
    .map((p) => ({ ...p, gender: base.get(p.base)?.gender === 'nu' ? 'nữ' : 'nam' }));
  return {
    custom: presets,
    base: FLOW_BASE_VOICES.map((v) => ({ name: v.name, gender: v.gender === 'nu' ? 'nữ' : 'nam', desc: v.desc })),
    howTo: [
      'Nhân vật trong video Flow chỉ nói được bằng một trong 15 giọng gốc; giọng custom = giọng gốc + cách nói.',
      'Nhân vật dùng lại (mặt + giọng chủ đã duyệt) nằm ở thư viện nhân vật: gọi cast_list trước, có sẵn thì dùng, không tự tạo nhân vật mới.',
      'Nhân vật mới tạo trong Founder OS (Video Studio › Characters, hoặc cast_save khi chủ duyệt), KHÔNG tạo bằng flow_character: dùng ảnh nhân vật làm reference_images, voice = <base>, chép <prompt> vào mô tả cảnh.',
      'Trong mỗi cảnh có người nói: viết cách nói theo <prompt> vào mô tả cảnh (Flow diễn theo nhưng vẫn giữ giọng gốc).',
      'Lời đọc ngoài hình: flow_narrate engine "gemini", voice = <base>, style = <prompt> (giữ ngắn, vài chữ).',
      'Không thấy giọng hợp ngữ cảnh thì chọn giọng gốc gần nhất theo giới tính/độ trầm và tự viết cách nói; không bịa tên giọng.',
    ],
  };
}
