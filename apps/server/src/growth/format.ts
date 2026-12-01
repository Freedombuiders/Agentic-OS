// Định dạng tệp bản ghi 10X Growth OS — port y hệt plugin Obsidian "10X Tony Business Growth OS"
// (hàm ps/ic/nc trong main.js) để plugin và app đọc/ghi chung một thư mục.
import {
  GROWTH_APP_NAME,
  GROWTH_REGISTRY,
  GROWTH_SCHEMA_VERSION,
  GROWTH_TAG,
  growthTitle,
  isGrowthKind,
  type GrowthKind,
  type GrowthRecord,
} from '@aios/shared';

export const DATA_FENCE = 'kwho-data';
const DATA_RE = new RegExp('```' + DATA_FENCE + '\\r?\\n([\\s\\S]*?)\\r?\\n```', 'm');
const KIND_RE = /^kwho_kind:\s*([A-Za-z]+)\s*$/m;
const IMAGE_RE = /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif|svg)$/i;

export class RecordFormatError extends Error {}

/** Trường đính kèm chung (nhãn mục "Tệp đính kèm" trong tệp). */
const ATTACHMENT_FIELDS: [string, string][] = [
  ['ownerPhotos', 'Ảnh chủ doanh nghiệp'],
  ['sitePhotos', 'Ảnh hiện trạng quy trình, báo cáo'],
  ['contractScans', 'Bản scan hợp đồng đã ký'],
  ['portraits', 'Ảnh chân dung (từ mạng — chỉ dùng nội bộ)'],
  ['quickShots', 'Ảnh chụp màn hình'],
  ['storyShots', 'Ảnh minh chứng câu chuyện'],
];

type Rec = Record<string, unknown>;
const arr = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]) : []);

function nestedAttachments(kind: GrowthKind, r: Rec): [string, unknown][] {
  if (kind !== 'researchProfile') return [];
  return [
    ...arr(r.houses).map((h, i): [string, unknown] => [`Dự án: ${(h.name as string) || `#${i + 1}`}`, h.photos]),
    ...arr(r.socials).map((s, i): [string, unknown] => [`Mạng xã hội: ${(s.channel as string) || `#${i + 1}`}`, s.shots]),
    ...arr(r.contents).map((c, i): [string, unknown] => [`Content: ${(c.title as string) || `#${i + 1}`}`, c.shots]),
  ];
}

/** Ô giá trị trong bảng đọc nhanh. */
export function cell(v: unknown): string {
  if (v == null || v === '') return '—';
  if (Array.isArray(v)) return v.length ? `${v.length} mục` : '—';
  if (typeof v === 'object') return '(xem khối dữ liệu)';
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  return String(v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').slice(0, 160);
}

/** Bản ghi → nội dung tệp .md (giống hệt plugin). */
export function serializeRecord(kind: GrowthKind, r: GrowthRecord): string {
  const def = GROWTH_REGISTRY[kind];
  const title = growthTitle(kind, r);
  const out: string[] = [
    '---',
    `kwho_id: ${JSON.stringify(r.id)}`,
    `kwho_kind: ${kind}`,
    `kwho_schema: ${r.schemaVersion}`,
    `kwho_revision: ${r.revision}`,
    `kwho_demo: ${r.isDemo}`,
    `kwho_deleted: ${r.deletedAt !== null}`,
    `updated: ${JSON.stringify(r.updatedAt)}`,
    `tags: [${GROWTH_TAG}]`,
    '---',
    `# ${def.label}: ${title}`,
    '',
    `> [!info] Bản ghi do **${GROWTH_APP_NAME}** quản lý. Hãy sửa trong plugin.`,
    '> Khối `kwho-data` ở cuối tệp là nguồn chuẩn; bảng dưới đây chỉ để đọc nhanh và được sinh lại mỗi lần lưu.',
  ];
  if (r.isDemo) out.push('', '> [!warning] CASE GIẢ LẬP – DỮ LIỆU MINH HỌA. Không phải giao dịch thật, không vào báo cáo thật.');
  if (r.deletedAt) out.push('', `> [!danger] Đã xoá mềm lúc ${r.deletedAt}. Khôi phục trong plugin → Cài đặt → Thùng rác.`);
  out.push('', '| Trường | Giá trị |', '|---|---|');
  for (const [k, v] of Object.entries(r)) {
    if (k === 'schemaVersion' || k === 'revision') continue;
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) continue;
    out.push(`| ${k} | ${cell(v)} |`);
  }
  const groups = [
    ...ATTACHMENT_FIELDS.map(([k, label]): [string, unknown] => [label, (r as Rec)[k]]),
    ...nestedAttachments(kind, r as Rec),
  ].filter((g): g is [string, string[]] => Array.isArray(g[1]) && g[1].length > 0);
  if (groups.length) {
    out.push('', '## Tệp đính kèm');
    for (const [label, files] of groups) {
      out.push('', `**${label}**`, '');
      for (const f of files) out.push(IMAGE_RE.test(f) ? `![[${f}|220]]` : `- [[${f}]]`);
    }
  }
  out.push('', '```' + DATA_FENCE, JSON.stringify(r, null, 1), '```', '');
  return out.join('\n');
}

/** Nội dung tệp → { kind, record } (chưa nâng lược đồ). */
export function parseRecordFile(text: string): { kind: GrowthKind; record: GrowthRecord } {
  const m = DATA_RE.exec(text);
  if (!m) throw new RecordFormatError('Không thấy khối dữ liệu kwho-data.');
  let rec: unknown;
  try {
    rec = JSON.parse(m[1] ?? '');
  } catch (e) {
    throw new RecordFormatError(`Khối dữ liệu hỏng JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!rec || typeof rec !== 'object' || typeof (rec as Rec).id !== 'string') throw new RecordFormatError('Khối dữ liệu thiếu mã (id).');
  const k = KIND_RE.exec(text)?.[1];
  if (!isGrowthKind(k)) throw new RecordFormatError(`Loại bản ghi không hợp lệ: ${k ?? '(trống)'}.`);
  return { kind: k, record: rec as GrowthRecord };
}

export interface Migrated {
  record: GrowthRecord;
  migrated: boolean;
  readOnly: boolean;
  note: string;
}

/** Nâng lược đồ + bù trường mặc định còn thiếu (giống nc() của plugin). */
export function migrateRecord(kind: GrowthKind, input: GrowthRecord): Migrated {
  let v = typeof input.schemaVersion === 'number' ? input.schemaVersion : 0;
  if (v > GROWTH_SCHEMA_VERSION) {
    return {
      record: input,
      migrated: false,
      readOnly: true,
      note: `Bản ghi lược đồ v${v} mới hơn ứng dụng (v${GROWTH_SCHEMA_VERSION}) — chỉ đọc. Hãy cập nhật.`,
    };
  }
  const from = v;
  let r: Rec = { ...input };
  while (v < GROWTH_SCHEMA_VERSION) {
    if (v === 0) r = { revision: 0, origin: 'import', deletedAt: null, isDemo: false, ...r };
    v++;
  }
  if (kind === 'researchProfile' && !('needs' in r) && typeof r.fears === 'string' && r.fears.trim()) {
    r.needs = [
      { id: 'pain-tu-noi-lo', kind: 'pain', text: r.fears.trim(), type: '', weight: null, star: true, jobId: '', currentWay: '', satisfied: '', tried: '', evidence: '', link: '', fit: '', fitHow: '', contentId: '' },
    ];
  }
  for (const [k, d] of Object.entries(GROWTH_REGISTRY[kind].defaults())) if (!(k in r)) r[k] = d;
  r.schemaVersion = GROWTH_SCHEMA_VERSION;
  const migrated = from !== GROWTH_SCHEMA_VERSION;
  return { record: r as GrowthRecord, migrated, readOnly: false, note: migrated ? `Đã nâng lược đồ v${from} → v${GROWTH_SCHEMA_VERSION}.` : '' };
}

/** Chuẩn hoá đường dẫn kiểu vault: "/", không "/" đầu-cuối, NBSP → space. */
export function normVaultPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '').replace(/ /g, ' ');
}

export function auditFileHeader(day: string): string {
  return `# Nhật ký ${GROWTH_APP_NAME} — ${day}\n\n> Mỗi dòng là một sự kiện (JSON). Plugin chỉ ghi thêm, không sửa dòng cũ.\n\n`;
}
