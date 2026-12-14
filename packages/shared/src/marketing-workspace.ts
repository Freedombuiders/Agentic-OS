import { z } from 'zod';

export const workspaceIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'Mã chỉ gồm chữ thường, số và dấu gạch ngang');
const text = (max = 2000) => z.string().trim().max(max);
export const brainRefSchema = z.object({ folderId: workspaceIdSchema, path: text(500).min(1, 'Nhập đường dẫn ghi chú hoặc tài sản trong Brain'), label: text(160).default('') });
export type BrainRef = z.infer<typeof brainRefSchema>;
export const VOICE_PROVIDERS = ['vieneu', 'vieneu-local', 'elevenlabs', 'minimax', 'heygen', 'other'] as const;
export type VoiceProvider = (typeof VOICE_PROVIDERS)[number];
export const VOICE_PROVIDER_LABELS: Record<VoiceProvider, string> = {
  vieneu: 'VieNeu API',
  'vieneu-local': 'VieNeu Local',
  elevenlabs: 'ElevenLabs',
  minimax: 'MiniMax',
  heygen: 'HeyGen',
  other: 'Khác',
};
/** Ngôn ngữ video: mỗi nhân vật chọn một giọng mặc định cho từng ngôn ngữ (vd VieNeu cho tiếng Việt, ElevenLabs cho tiếng Anh). */
export const VOICE_LANGUAGES = ['vi', 'en'] as const;
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number];
export const VOICE_LANGUAGE_LABELS: Record<VoiceLanguage, string> = { vi: 'Tiếng Việt', en: 'Tiếng Anh' };
/** Mã ngôn ngữ ghi tay ("vi-VN", "English") → vi/en; không nhận ra thì null. */
export function voiceLang(raw: string | null | undefined): VoiceLanguage | null {
  const s = (raw ?? '').trim().toLowerCase();
  if (/^(vi|vn|viet|tiếng việt|tieng viet)/.test(s)) return 'vi';
  if (/^(en|eng|english|tiếng anh|tieng anh)/.test(s)) return 'en';
  return null;
}
export const personaLookSchema = z.object({
  id: workspaceIdSchema, name: text(120).min(1, 'Nhập tên diện mạo'), kind: z.enum(['cartoon', 'comic', 'heygen', 'photo']),
  aspect: z.enum(['9:16', '16:9', '1:1', '4:5']), description: text(),
  reference: brainRefSchema.nullable().default(null),
  references: z.array(brainRefSchema).max(120).default([]),
  avatarId: text(200).default(''),
});
export const personaVoiceSchema = z.object({
  id: workspaceIdSchema, name: text(120).min(1, 'Nhập tên giọng đọc'), provider: z.enum(VOICE_PROVIDERS),
  voiceId: text(200), language: text(30).default('vi'), pronunciation: text().default(''),
  apiBaseUrl: text(500).optional(), model: text(120).optional(),
});
export const marketingPersonaSchema = z.object({
  id: workspaceIdSchema, name: text(120).min(1, 'Nhập tên nhân vật'), description: text().default(''),
  identity: text(5000).default(''), portrait: brainRefSchema.nullable().default(null),
  photos: z.array(brainRefSchema).max(60).default([]),
  looks: z.array(personaLookSchema).max(30).default([]), voices: z.array(personaVoiceSchema).max(30).default([]),
  defaultVoiceId: workspaceIdSchema.nullable().default(null),
  /** Giọng mặc định theo ngôn ngữ video. Trống thì lấy giọng đầu tiên cùng ngôn ngữ, rồi tới defaultVoiceId. */
  voiceByLang: z.object({ vi: workspaceIdSchema.nullable().default(null), en: workspaceIdSchema.nullable().default(null) }).default({ vi: null, en: null }),
});
export type MarketingPersona = z.infer<typeof marketingPersonaSchema>;
export type PersonaLook = z.infer<typeof personaLookSchema>;
export type PersonaVoice = z.infer<typeof personaVoiceSchema>;

export function dedupeBrainRefs(refs: Array<BrainRef | null | undefined>): BrainRef[] {
  const seen = new Set<string>();
  const out: BrainRef[] = [];
  for (const r of refs) {
    if (!r?.path) continue;
    const key = `${r.folderId}:${r.path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}
export const personaPhotos = (p: Pick<MarketingPersona, 'portrait'> & { photos?: BrainRef[] }) => dedupeBrainRefs([p.portrait, ...(p.photos ?? [])]);
export const lookReferences = (l: Pick<PersonaLook, 'reference'> & { references?: BrainRef[] }) => dedupeBrainRefs([l.reference, ...(l.references ?? [])]);
export function formatVoiceBadge(v: Pick<PersonaVoice, 'name' | 'provider' | 'voiceId'>): string {
  const providerLabel = VOICE_PROVIDER_LABELS[v.provider] ?? v.provider;
  const title = (v.name || v.voiceId || 'Giọng đọc').trim();
  return title.toLowerCase().includes(providerLabel.toLowerCase()) ? title : `${title} · ${providerLabel}`;
}
export interface VoiceCatalogItem {
  id: string;
  name: string;
  gender?: string;
  description?: string;
  custom?: boolean;
}
export const VIENEU_CLOUD_URL = 'https://api.vieneu.io/api/v1';
export const VIENEU_CLOUD_MODEL = 'vieneu-v4';
/** POST /api/marketing/workspace/voices/preview → âm thanh mẫu (mp3/wav) để nghe thử. */
export const voicePreviewSchema = z.object({
  provider: z.enum(['vieneu', 'vieneu-local']),
  voiceId: text(200).min(1, 'Chọn giọng trước khi nghe thử'),
  apiBaseUrl: text(500).optional(),
  model: text(120).optional(),
  text: text(300).optional(),
});
export interface WorkspaceVoiceCatalog {
  /** cloud: địa chỉ là VieNeu Cloud (api.vieneu.io, engine v4, cần khoá vn_sk_…). hasKey: đã lưu khoá API. */
  vieneuApi: { online: boolean; apiBaseUrl: string; model: string; voices: VoiceCatalogItem[]; error?: string; cloud: boolean; hasKey: boolean };
  vieneuLocal: { available: boolean; source: string | null; model: string; voices: VoiceCatalogItem[] };
}
/** Giọng & luật content theo Brendan Kane (Nền móng thương hiệu, bước 3 và 6). Bot viết làm theo, Bot Kiểm duyệt chấm theo. */
export const BRAND_ADDRESS_PRESETS = ['tony-anh-chi', 'minh-ban', 'toi-cac-ban', 'custom'] as const;
export const BRAND_CTA_STYLES = ['democratic', 'benevolent', 'laissez-faire'] as const;
export const BRAND_CTA_STYLE_LABELS: Record<(typeof BRAND_CTA_STYLES)[number], string> = { democratic: 'Hỏi ý kiến', benevolent: 'Quan tâm', 'laissez-faire': 'Thoải mái' };
/** none: không logo/intro thương hiệu · end: chỉ cuối video · subtle: góc nhỏ suốt video. Kane: tối thiểu trước, thêm dần sau khi format đã viral. */
export const BRAND_LEVELS = ['none', 'end', 'subtle'] as const;
export const brandStyleSchema = z.object({
  address: z.enum(BRAND_ADDRESS_PRESETS).default('tony-anh-chi'),
  /** Khi address = custom, vd "em / các chị". */
  addressCustom: text(80).default(''),
  /** Năng lượng giọng 1–10. */
  energy: z.number().int().min(1).max(10).default(7),
  /** % mục tiêu Cảm xúc / Dữ kiện / Vui (Communication Algorithm, tổng nên ≥ 75). */
  mix: z.object({ feelings: z.number().int().min(0).max(100).default(30), facts: z.number().int().min(0).max(100).default(25), fun: z.number().int().min(0).max(100).default(20) })
    .default({ feelings: 30, facts: 25, fun: 20 }),
  blockValues: z.boolean().default(true),
  blockAutocratic: z.boolean().default(true),
  ctaStyle: z.enum(BRAND_CTA_STYLES).default('benevolent'),
  keepEnglish: z.array(text(60).min(1)).max(40).default([]),
  lastDabs: z.array(text(300).min(1)).max(20).default([]),
  brandLevel: z.enum(BRAND_LEVELS).default('end'),
  /** Điều cần tránh thêm (ngoài 4 lỗi kéo xuống của Kane). */
  avoid: z.array(text(200).min(1)).max(30).default([]),
});
export type BrandStyle = z.infer<typeof brandStyleSchema>;

/** Kho tài sản của brand: ảnh của chủ/sản phẩm, clip B-roll (cảnh quay sẵn) và thư mục trên máy. Bot lấy qua MCP brand_assets. */
export const BRAND_ASSET_KINDS = ['photo', 'broll', 'music', 'other'] as const;
export type BrandAssetKind = (typeof BRAND_ASSET_KINDS)[number];
export const brandAssetFolderSchema = z.object({
  kind: z.enum(BRAND_ASSET_KINDS),
  /** Đường dẫn tuyệt đối tới thư mục trên máy chủ AIOS, vd /Users/tony/Movies/B-roll. */
  path: text(1000).min(1, 'Nhập đường dẫn thư mục').refine((v) => v.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(v) || v.startsWith('~/'), 'Đường dẫn thư mục phải là đường dẫn tuyệt đối'),
  label: text(160).default(''),
});
export type BrandAssetFolder = z.infer<typeof brandAssetFolderSchema>;
export const brandLibrarySchema = z.object({
  photos: z.array(brainRefSchema).max(300).default([]),
  broll: z.array(brainRefSchema).max(500).default([]),
  folders: z.array(brandAssetFolderSchema).max(20).default([]),
});
export type BrandLibrary = z.infer<typeof brandLibrarySchema>;

export const marketingBrandSchema = z.object({
  style: brandStyleSchema.default(brandStyleSchema.parse({})),
  id: workspaceIdSchema, name: text(120).min(1, 'Nhập tên thương hiệu'), kind: z.enum(['personal', 'company', 'product']).default('company'),
  status: z.enum(['draft', 'active', 'paused']).default('draft'), positioning: text(5000).default(''), audience: text(5000).default(''),
  pillars: z.array(text(300)).max(30).default([]), voice: text(5000).default(''), speaking: text(3000).default(''),
  chat: text(3000).default(''), rules: text(5000).default(''), cta: text(2000).default(''),
  colors: z.array(z.string().regex(/^#[a-f0-9]{6}$/i, 'Màu phải có dạng #6F00FF')).max(12).default([]),
  font: text(200).default(''), logo: brainRefSchema.nullable().default(null),
  sources: z.array(brainRefSchema).max(20).default([]),
  channelIds: z.array(text(200).min(1)).max(100).default([]),
  /** Ngách nghiên cứu brand theo dõi (bảng niches). Nhiều brand dùng chung một ngách. */
  nicheIds: z.array(text(60).min(1)).max(10).default([]),
  personaIds: z.array(workspaceIdSchema).max(30).default([]), defaultPersonaId: workspaceIdSchema.nullable().default(null),
  /** KOL AI (nhân vật thư viện Video Studio, mã ch_…) thương hiệu dùng; defaultKolId là KOL chính. */
  kolIds: z.array(text(120).min(1)).max(30).default([]), defaultKolId: text(120).nullable().default(null),
  library: brandLibrarySchema.default({ photos: [], broll: [], folders: [] }),
});
export type MarketingBrand = z.infer<typeof marketingBrandSchema>;
export const marketingCatalogSchema = z.object({
  version: z.literal(1).default(1), brands: z.array(marketingBrandSchema).max(100).default([]),
  personas: z.array(marketingPersonaSchema).max(100).default([]),
});
export type MarketingCatalog = z.infer<typeof marketingCatalogSchema>;
export interface MarketingWorkspace {
  folderId: string; folderName: string; path: string; hash: string | null;
  catalog: MarketingCatalog;
  folders: Array<{ id: string; name: string; path: string; exists: boolean }>;
}
export const workspaceWriteSchema = z.object({ folderId: workspaceIdSchema, expectHash: z.string().length(64).nullable() });
export const videoSelectionSchema = z.object({
  folderId: workspaceIdSchema, brandId: workspaceIdSchema,
  channelId: text(200).optional(), personaId: workspaceIdSchema.nullable().optional(), lookId: workspaceIdSchema.optional(), voiceId: workspaceIdSchema.optional(),
  /** Ngôn ngữ lời thoại. Chưa chọn giọng thì lấy giọng mặc định của nhân vật cho ngôn ngữ này. */
  language: z.enum(VOICE_LANGUAGES).optional(),
  aspect: z.enum(['9:16', '16:9', '1:1', '4:5']).default('9:16'),
});
export type VideoSelection = z.infer<typeof videoSelectionSchema>;
export const videoBriefInputSchema = videoSelectionSchema.extend({
  title: text(200).min(1, 'Nhập tên video'), goal: text(5000).min(1, 'Nhập mục tiêu video'),
  durationS: z.number().int().min(5).max(36000).default(60), script: text(50000).default(''),
});
export type VideoBriefInput = z.infer<typeof videoBriefInputSchema>;
export interface VideoContext {
  selection: VideoSelection; brand: MarketingBrand; persona: MarketingPersona | null;
  look: PersonaLook | null; voice: PersonaVoice | null;
  channel: { id: string; name: string; platform: string } | null;
  sources: Array<BrainRef & { hash: string; content: string }>;
  catalogHash: string; warnings: string[]; markdown: string;
}
export const videoContextSchema = z.object({
  selection: videoSelectionSchema, brand: marketingBrandSchema, persona: marketingPersonaSchema.nullable(),
  look: personaLookSchema.nullable(), voice: personaVoiceSchema.nullable(),
  channel: z.object({ id: z.string(), name: z.string(), platform: z.string() }).nullable(),
  sources: z.array(brainRefSchema.extend({ hash: z.string().length(64), content: z.string().max(10000) })).max(20),
  catalogHash: z.string().length(64), warnings: z.array(z.string()), markdown: z.string().max(200000),
});
export interface VideoBrief {
  id: string; title: string; brandId: string; brandName: string; createdAt: string;
  folderId: string; path: string; hash: string; script: string; input: VideoBriefInput; context: VideoContext;
}
