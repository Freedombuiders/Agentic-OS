import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dedupeBrainRefs, marketingBrandSchema, marketingPersonaSchema, type BrainRef, type MarketingPersona } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { BrainError } from '../../brain/errors.js';
import { createFolder, loadFolders } from '../../brain/folders.js';
import { readNote } from '../../brain/notes.js';
import { workspace, saveCatalog } from './store.js';
import { seqEach } from "../../lib/seq.js";

export const tonyVault = () => path.join(os.homedir(), 'Developer/GitHub/tony-brain');

const PHOTO_LABELS: Record<string, string> = {
  'tony-hoang-avatar-fanpage.jpg': 'Chân dung chuẩn Tony',
  'tony-hoang-ai-base-camp-2026-ban-laptop.jpg': 'AI Base Camp 2026 · bàn laptop',
  'tony-hoang-vmm-sapa-ve-dich-huy-chuong.png': 'VMM Sa Pa · về đích 21km',
  'tony-hoang-vmm-sapa-giang-tay-tren-nui.png': 'VMM Sa Pa · trên núi',
  'tony-hoang-amazon-seller-sp-api-ads-api-mcp-chup-nhom.png': 'Sự kiện Amazon SP-API & MCP',
  'tony-hoang-bao-vietnamtravel-ai-base-camp-2026-chup-man-hinh.png': 'Báo VietnamTravel nhắc tên Tony',
};

const POSE_LABELS: Record<string, string> = {
  'to-01-tu-the-chinh': 'Tờ 6 tư thế chính',
  'to-02-cam-xuc': 'Tờ 6 tư thế cảm xúc',
  'to-dien-thoai': 'Tờ 6 tư thế điện thoại',
  'to-03-tv': 'Tờ 6 tư thế TV & máy',
  'to-nhan-vat-v2': 'Tờ chuẩn 6 tư thế v2',
  'tong-quan-canh-mau': 'Tổng quan 10 cảnh mẫu',
  'gioi-thieu': 'Giới thiệu',
  'chi-len': 'Chỉ lên',
  'like': 'Giơ ngón cái (Like)',
  'vay-chao': 'Vẫy chào',
  'buon': 'Buồn / khó khăn',
  'soc': 'Sốc / ngạc nhiên',
  'an-mung': 'Ăn mừng',
  'nhun-vai': 'Nhún vai lưu ý',
  'xuc-dong': 'Xúc động',
  'cam-dien-thoai': 'Cầm điện thoại chỉ vào',
  'dien-thoai-wow': 'Điện thoại ngạc nhiên',
  'dien-thoai-like': 'Điện thoại + Like',
  'gio-ngon': 'Giơ 1 ngón lưu ý',
  'chi-ngang': 'Chỉ ngang sang trái',
  'khoanh-tay': 'Khoanh tay tự tin',
  'dieu-khien-tv': 'Cầm điều khiển TV',
  'chi-xuong': 'Chỉ xuống trái',
  'ba-ngon': 'Giơ 3 ngón',
  'suy-nghi': 'Suy nghĩ',
  'ok-tay': 'Ra dấu OK',
  'ban-lam-viec': 'Ngồi bàn làm việc',
  'ao-len-vay-chao': 'Cảnh áo len vẫy chào',
  'ao-len-can-mat': 'Cảnh áo len cận mặt',
  'polo-ban-lam-viec': 'Cảnh polo bàn làm việc',
  'so-mi-xanh-day-viec': 'Cảnh sơ mi xanh đầy việc',
  'hoodie-dem': 'Cảnh hoodie đêm',
  'hoodie-khoe-dien-thoai': 'Cảnh hoodie khoe điện thoại',
  'ao-phong-lai-xe': 'Cảnh áo phông lái xe',
  'ao-cong-nhan-canh-dong': 'Cảnh áo công nhân ngoài đồng',
  'hoc-sinh-cap-3': 'Cảnh Tony học sinh cấp 3',
  'vest-va-hoc-sinh': 'Cảnh vest & học sinh',
};

function humanizeFile(file: string): string {
  if (PHOTO_LABELS[file]) return PHOTO_LABELS[file]!;
  const stem = file.replace(/\.[^.]+$/, '').replace(/-goc$/, '');
  return POSE_LABELS[stem] ?? stem.replace(/-/g, ' ');
}

function listImages(vault: string, relDir: string, filter?: (name: string, all: Set<string>) => boolean): string[] {
  const abs = path.join(vault, relDir);
  let names: string[];
  try { names = fs.readdirSync(abs); } catch { return []; }
  const imgs = names.filter((n) => /\.(png|jpe?g|webp)$/i.test(n) && !n.includes('khong-dung')).sort();
  const set = new Set(imgs);
  return imgs.filter((n) => (filter ? filter(n, set) : true)).map((n) => `${relDir}/${n}`);
}

export function buildTonyPersonaAssets(vault: string, sourceId: string) {
  const assetRoot = '_ASSETS/Attachments/Brand/Tony Hoang';
  const ref = (rel: string, label?: string): BrainRef => ({ folderId: sourceId, path: rel, label: label ?? humanizeFile(path.basename(rel)) });
  const image = (rel: string, label?: string) => (fs.existsSync(path.join(vault, rel)) ? ref(rel, label) : null);

  const portrait = image(`${assetRoot}/08-photography/mat-that/tony-mat-that-sapa-chinh-dien.png`, 'Mặt thật chính diện (Sapa)');
  const photos = dedupeBrainRefs([
    portrait,
    ...listImages(vault, `${assetRoot}/08-photography/mat-that`).map((p) => ref(p)),
    ...listImages(vault, `${assetRoot}/08-photography/cuoc-song`).map((p) => ref(p)),
  ]);

  const reelPrimary = image(`${assetRoot}/09-nhan-vat/bo/gioi-thieu.png`, 'Giới thiệu');
  const reelRefs = dedupeBrainRefs([
    reelPrimary,
    ...listImages(vault, `${assetRoot}/09-nhan-vat/to`).map((p) => ref(p)),
    ...listImages(vault, `${assetRoot}/09-nhan-vat/bo`, (name, all) => {
      if (/-(mieng|mat-nham)(-|\.)/i.test(name)) return false;
      if (name.endsWith('-goc.png') && all.has(name.replace(/-goc\.png$/, '.png'))) return false;
      return true;
    }).map((p) => ref(p)),
  ]);

  const comicPrimary = image(`${assetRoot}/09-nhan-vat/ngang-truyen-tranh/tu-the/gioi-thieu.png`, 'Giới thiệu');
  const comicRefs = dedupeBrainRefs([
    comicPrimary,
    image(`${assetRoot}/09-nhan-vat/ngang-truyen-tranh/to-nhan-vat-v2.png`, 'Tờ chuẩn 6 tư thế v2'),
    ...listImages(vault, `${assetRoot}/09-nhan-vat/ngang-truyen-tranh/tu-the`).map((p) => ref(p)),
    image(`${assetRoot}/09-nhan-vat/ngang-truyen-tranh/tong-quan-canh-mau.jpg`, 'Tổng quan 10 cảnh mẫu'),
    ...listImages(vault, `${assetRoot}/09-nhan-vat/ngang-truyen-tranh/canh-mau`).map((p) => ref(p)),
  ]);

  return { portrait, photos, reelPrimary, reelRefs, comicPrimary, comicRefs };
}

export async function importTony(ctx: ServerContext, folderId: string, expectHash: string | null) {
  const w = await workspace(ctx, folderId);
  if (w.hash !== expectHash) throw new BrainError('Hồ sơ đã thay đổi. Tải lại trước khi nhập.', 409);
  const vault = tonyVault();
  if (!fs.existsSync(path.join(vault, '90 CONTENT/Thương Hiệu Cá Nhân/Brand Tony Hoang/00 Brand Tony Hoang.md'))) throw new BrainError('Chưa tìm thấy bộ brand Tony trong Tony Brain trên máy này.', 404);
  let source = loadFolders(ctx).find((f) => path.resolve(f.absPath) === path.resolve(vault));
  const sourceAdded = !source;
  if (!source) source = createFolder(ctx, { name: 'Tony Brain', path: vault });
  const ref = (rel: string, label: string): BrainRef => ({ folderId: source.id, path: rel, label });
  const brandRoot = '90 CONTENT/Thương Hiệu Cá Nhân/Brand Tony Hoang';
  // Xác minh file gốc trước khi đưa đường dẫn vào hồ sơ. Không sửa file trong vault nguồn.
  const sources = [
    ref(`${brandRoot}/Giọng Văn — Tony Hoang.md`, 'Giọng văn Tony — nguồn chuẩn'),
    ref(`${brandRoot}/Brand Guideline — Tony Hoang v1.0.md`, 'Nhận diện Tony'),
    ref(`${brandRoot}/Brand Trong Video.md`, 'Quy tắc video Tony'),
  ].filter((r) => fs.existsSync(path.join(vault, r.path)));
  await seqEach(sources, async (r) => await readNote(ctx, r.folderId, r.path));
  const added: string[] = [];
  const assets = buildTonyPersonaAssets(vault, source.id);
  const defaultVoices: MarketingPersona['voices'] = [
    {
      id: 'hoang-vieneu', name: 'Hoàng', provider: 'vieneu', voiceId: 'Hoàng', language: 'vi',
      pronunciation: 'Giọng Hoàng trong VieNeu API (/v1/audio/speech; kiểm tra /v1/voices trước khi tạo giọng).',
      apiBaseUrl: 'http://127.0.0.1:8000/v1', model: 'vieneu-v3-turbo',
    },
    {
      id: 'hoang-vieneu-local', name: 'Hoàng', provider: 'vieneu-local', voiceId: 'Hoàng', language: 'vi',
      pronunciation: 'Giọng Hoàng chạy trực tiếp bằng VieNeu Local trên máy (~/Developer/GitHub/VieNeu-TTS).',
      model: 'vieneu-v3-turbo',
    },
  ];

  const existingPersona = w.catalog.personas.find((p) => p.id === 'tony-hoang');
  if (!existingPersona) {
    w.catalog.personas.push(marketingPersonaSchema.parse({
      id: 'tony-hoang', name: 'Tony Hoang', description: 'Người đại diện của thương hiệu Tony Hoang.',
      identity: 'Giữ khuôn mặt Tony theo ảnh chuẩn: tóc đen vuốt lên, hai bên cắt ngắn, không kính. Quy tắc quần áo theo từng diện mạo.',
      portrait: assets.portrait,
      photos: assets.photos,
      looks: [
        { id: 'hoat-hinh-doc', name: 'Hoạt hình Reel dọc', kind: 'cartoon', aspect: '9:16', description: 'Vest navy #131628, sơ mi xanh nhạt, ghim tím #6F00FF. Nét viền dày, nửa người. Bộ tư thế và lớp miệng/mắt cùng thư mục 09-nhan-vat/bo/.', reference: assets.reelPrimary, references: assets.reelRefs, avatarId: '' },
        { id: 'truyen-tranh-ngang', name: 'Truyện tranh ngang', kind: 'comic', aspect: '16:9', description: 'Nét mực mảnh, màu trầm, toàn thân. Giữ khuôn mặt, đổi quần áo theo ngữ cảnh. Tờ chuẩn v2 và các tư thế trong 09-nhan-vat/ngang-truyen-tranh/.', reference: assets.comicPrimary, references: assets.comicRefs, avatarId: '' },
      ],
      voices: defaultVoices,
      defaultVoiceId: 'hoang-vieneu',
    }));
    added.push('Nhân vật Tony, bộ ảnh diện mạo và giọng VieNeu');
  } else {
    let changed = false;
    const nextPhotos = dedupeBrainRefs([...existingPersona.photos, ...assets.photos]);
    if (nextPhotos.length !== existingPersona.photos.length) {
      existingPersona.photos = nextPhotos;
      changed = true;
    }
    for (const look of existingPersona.looks) {
      const extra = look.id === 'hoat-hinh-doc' ? assets.reelRefs : look.id === 'truyen-tranh-ngang' ? assets.comicRefs : [];
      if (extra.length) {
        const merged = dedupeBrainRefs([...look.references, ...extra]);
        if (merged.length !== look.references.length) {
          look.references = merged;
          changed = true;
        }
      }
    }
    for (const dv of defaultVoices) {
      if (!existingPersona.voices.some((v) => v.provider === dv.provider || v.id === dv.id)) {
        existingPersona.voices.push(dv);
        changed = true;
      }
    }
    if (!existingPersona.defaultVoiceId && existingPersona.voices[0]) {
      existingPersona.defaultVoiceId = existingPersona.voices[0].id;
      changed = true;
    }
    if (changed) added.push('Bộ ảnh nhân vật & giọng đọc Tony Hoang');
  }

  if (!w.catalog.brands.some((b) => b.id === 'tony-hoang')) {
    w.catalog.brands.push(marketingBrandSchema.parse({
      id: 'tony-hoang', name: 'Tony Hoang', kind: 'personal', status: 'draft',
      positioning: 'Kiến Trúc Sư Hệ Thống Tăng Trưởng 10X. Tái cấu trúc trước. AI hóa sau.',
      audience: 'Chủ doanh nghiệp đã có khách và đội ngũ, nhưng hoạt động vẫn phụ thuộc người chủ. Chi tiết lấy từ note Giọng Văn — Tony Hoang.',
      voice: 'Xưng Tony, gọi anh chị. Có hệ thống, thực chiến, gần gũi. Người thầy đi trước và bạn đồng hành.',
      speaking: 'Câu ngắn, lời nói tự nhiên, ví dụ thực tế. Đối chiếu quy tắc giọng đọc trong note nguồn.',
      colors: ['#6F00FF', '#131628', '#FFFFFF'], font: 'Be Vietnam Pro',
      sources, personaIds: ['tony-hoang'], defaultPersonaId: 'tony-hoang',
    }));
    added.push('Thương hiệu Tony Hoang');
  }
  const rocketRef = ref('95 BUSINESS/Brand Guideline — Rocket AI.md', 'Nhận diện Rocket AI — nguồn chuẩn');
  if (!w.catalog.brands.some((b) => b.id === 'rocket-ai') && fs.existsSync(path.join(vault, rocketRef.path))) {
    await readNote(ctx, rocketRef.folderId, rocketRef.path);
    w.catalog.brands.push(marketingBrandSchema.parse({ id: 'rocket-ai', name: 'Rocket AI', status: 'draft', kind: 'company', colors: ['#0A0A0D', '#8B5CF6', '#FF4B1C'], sources: [rocketRef] }));
    added.push('Thương hiệu Rocket AI');
  }
  return { workspace: await saveCatalog(ctx, folderId, expectHash, w.catalog), added, sourceAdded };
}
