// Hồ sơ có cấu trúc trong Kho kiến thức (docs/KHO-CHINH.md mục 6b): một file .md = frontmatter phẳng (aios_kind,
// aios_schema, aios_revision, trang_thai…) + khối hiển thị máy sinh + khối ```aios-data (JSON) là nguồn chuẩn.
// Học từ 10X Tony Business Growth OS (khối kwho-data) và BIZ.MKT.OS (md cho người, json cho máy).
import { z } from 'zod';
import { BRAIN_AREAS } from './brain-layout.js';

export const RECORD_DATA_FENCE = 'aios-data';
export const RECORD_VIEW_BLOCK = 'hien-thi';

export const RECORD_STATES = ['nhap', 'cho-duyet', 'da-duyet', 'het-hieu-luc'] as const;
export type RecordState = (typeof RECORD_STATES)[number];
export const RECORD_STATE_LABELS: Record<RecordState, string> = {
  nhap: 'Nháp', 'cho-duyet': 'Chờ duyệt', 'da-duyet': 'Đã duyệt', 'het-hieu-luc': 'Hết hiệu lực',
};

/** Một ý trong canvas: nội dung + đã kiểm chứng hay mới là giả định + nguồn (link [[ghi chú]] hoặc mô tả). */
export const canvasItemSchema = z.object({
  text: z.string().trim().min(1).max(600),
  xacNhan: z.enum(['da-xac-nhan', 'gia-dinh']).default('gia-dinh'),
  nguon: z.string().trim().max(400).optional(),
});
export type CanvasItem = z.infer<typeof canvasItemSchema>;
const items = z.array(canvasItemSchema).max(40).default([]);

// ── Business Model Canvas (Strategyzer, 9 khối) ──
export const BMC_BLOCKS = [
  'keyPartners', 'keyActivities', 'keyResources', 'valuePropositions', 'customerRelationships',
  'channels', 'customerSegments', 'costStructure', 'revenueStreams',
] as const;
export type BmcBlock = (typeof BMC_BLOCKS)[number];
export const BMC_BLOCK_LABELS: Record<BmcBlock, { vi: string; en: string; hint: string }> = {
  customerSegments: { vi: 'Phân khúc khách hàng', en: 'Customer Segments', hint: 'Mình tạo giá trị cho ai? Ai là khách quan trọng nhất?' },
  valuePropositions: { vi: 'Giá trị đề xuất', en: 'Value Propositions', hint: 'Giải quyết vấn đề gì, thoả mãn nhu cầu gì của khách?' },
  channels: { vi: 'Kênh', en: 'Channels', hint: 'Khách biết, mua, nhận và được hỗ trợ qua đâu?' },
  customerRelationships: { vi: 'Quan hệ khách hàng', en: 'Customer Relationships', hint: 'Giữ và phát triển quan hệ với từng phân khúc thế nào?' },
  revenueStreams: { vi: 'Dòng doanh thu', en: 'Revenue Streams', hint: 'Khách trả tiền cho cái gì, bao nhiêu, cách nào?' },
  keyResources: { vi: 'Nguồn lực chính', en: 'Key Resources', hint: 'Tài sản quan trọng nhất để mô hình chạy được.' },
  keyActivities: { vi: 'Hoạt động chính', en: 'Key Activities', hint: 'Việc quan trọng nhất phải làm để giao giá trị.' },
  keyPartners: { vi: 'Đối tác chính', en: 'Key Partners', hint: 'Ai giúp mình làm điều mình không tự làm?' },
  costStructure: { vi: 'Cơ cấu chi phí', en: 'Cost Structure', hint: 'Chi phí lớn nhất nằm ở đâu?' },
};
// ── Phỏng vấn nhập liệu BMC: câu hỏi cố định theo khối, câu trả lời lưu trong hồ sơ (trường phongVan) ──
/** block null = câu mở đầu (tên, tóm tắt). Thứ tự = thứ tự hỏi (Strategyzer: khách → giá trị → kênh → … → chi phí). */
export interface BmcQuestion { id: string; block: BmcBlock | null; vi: string; en: string; hintVi?: string; hintEn?: string }
export const BMC_INTERVIEW: readonly BmcQuestion[] = [
  { id: 'gt1', block: null, vi: 'Doanh nghiệp (hoặc mô hình này) tên gì?', en: 'What is the business (or this model) called?' },
  { id: 'gt2', block: null, vi: 'Tóm tắt trong một câu: bạn bán gì, cho ai, giúp họ đạt được điều gì?', en: 'In one sentence: what do you sell, to whom, and what does it help them achieve?' },
  { id: 'cs1', block: 'customerSegments', vi: 'Hiện ai đang trả tiền cho bạn nhiều nhất? Mô tả 1–3 nhóm khách (nghề, quy mô, hoàn cảnh).', en: 'Who pays you the most today? Describe 1–3 customer groups (role, size, situation).' },
  { id: 'cs2', block: 'customerSegments', vi: 'Nhóm khách nào quan trọng nhất trong 12 tháng tới, vì sao?', en: 'Which group matters most for the next 12 months, and why?' },
  { id: 'vp1', block: 'valuePropositions', vi: 'Khách đang gặp vấn đề hoặc mong muốn gì mà bạn giải quyết?', en: 'What problem or desire do your customers have that you solve?' },
  { id: 'vp2', block: 'valuePropositions', vi: 'Vì sao họ chọn bạn thay vì tự làm hay chọn đối thủ? Bạn hứa kết quả cụ thể nào?', en: 'Why do they pick you over doing it themselves or a competitor? What concrete result do you promise?' },
  { id: 'ch1', block: 'channels', vi: 'Khách biết đến bạn qua đâu? (nội dung, giới thiệu, quảng cáo, sự kiện…)', en: 'How do customers find you? (content, referrals, ads, events…)' },
  { id: 'ch2', block: 'channels', vi: 'Khách mua, nhận sản phẩm/dịch vụ và được hỗ trợ qua đâu?', en: 'Where do customers buy, receive the product or service, and get support?' },
  { id: 'cr1', block: 'customerRelationships', vi: 'Bạn chăm sóc khách trước và sau khi mua thế nào? (tự động, 1-1, cộng đồng…)', en: 'How do you look after customers before and after they buy? (automated, 1:1, community…)' },
  { id: 'cr2', block: 'customerRelationships', vi: 'Điều gì khiến khách quay lại hoặc giới thiệu người khác?', en: 'What makes customers come back or refer others?' },
  { id: 'rs1', block: 'revenueStreams', vi: 'Khách trả tiền cho những gì, giá bao nhiêu? (gói, sản phẩm, phí định kỳ)', en: 'What do customers pay for, and how much? (packages, products, subscriptions)' },
  { id: 'rs2', block: 'revenueStreams', vi: 'Nguồn thu nào lớn nhất hiện nay, nguồn nào bạn muốn tăng?', en: 'Which revenue stream is biggest today, and which do you want to grow?' },
  { id: 'kr1', block: 'keyResources', vi: 'Tài sản quan trọng nhất để mô hình chạy được? (con người, công nghệ, thương hiệu, dữ liệu, vốn)', en: 'What assets matter most to make the model work? (people, tech, brand, data, capital)' },
  { id: 'kr2', block: 'keyResources', vi: 'Bạn có lợi thế gì mà đối thủ khó sao chép?', en: 'What advantage do you have that competitors would struggle to copy?' },
  { id: 'ka1', block: 'keyActivities', vi: 'Những việc nào phải làm thật tốt mỗi tuần để giao được giá trị?', en: 'Which activities must be done well every week to deliver the value?' },
  { id: 'ka2', block: 'keyActivities', vi: 'Việc nào đang tốn thời gian của bạn nhất?', en: 'Which work takes most of your time right now?' },
  { id: 'kp1', block: 'keyPartners', vi: 'Ai giúp bạn làm điều bạn không tự làm? (nhà cung cấp, đối tác kênh, freelancer, nền tảng)', en: 'Who helps you do what you don’t do yourself? (suppliers, channel partners, freelancers, platforms)' },
  { id: 'kp2', block: 'keyPartners', vi: 'Mất đối tác nào thì ảnh hưởng nặng nhất?', en: 'Which partner would hurt the most to lose?' },
  { id: 'co1', block: 'costStructure', vi: 'Chi phí lớn nhất mỗi tháng nằm ở đâu? Khoản nào cố định, khoản nào theo đơn?', en: 'Where are your biggest monthly costs? Which are fixed and which scale with sales?' },
  { id: 'co2', block: 'costStructure', vi: 'Khoản chi nào có thể cắt hoặc giao cho AI agent làm?', en: 'Which costs could be cut or handed to AI agents?' },
] as const;
export const BMC_QUESTION_IDS = BMC_INTERVIEW.map((q) => q.id);
/** Câu trả lời phỏng vấn: khoá = id câu hỏi (BMC_INTERVIEW), giá trị = lời chủ (hoặc bot ghi lại khi phỏng vấn trong chat). */
export const bmcInterviewSchema = z.record(z.string().trim().min(1).max(40), z.string().max(4000));
export type BmcInterview = z.infer<typeof bmcInterviewSchema>;

export const bmcDataSchema = z.object({
  ten: z.string().trim().min(1).max(160),
  moTa: z.string().trim().max(600).optional(),
  ...Object.fromEntries(BMC_BLOCKS.map((b) => [b, items])) as Record<BmcBlock, typeof items>,
  phongVan: bmcInterviewSchema.optional(),
});
export type BmcData = z.infer<typeof bmcDataSchema>;

// ── Value Proposition Canvas (Strategyzer): hồ sơ khách ↔ bản đồ giá trị, mỗi phân khúc một file ──
export const VPC_PROFILE = ['jobs', 'pains', 'gains'] as const;
export const VPC_MAP = ['products', 'painRelievers', 'gainCreators'] as const;
export type VpcBlock = (typeof VPC_PROFILE)[number] | (typeof VPC_MAP)[number];
export const VPC_BLOCK_LABELS: Record<VpcBlock, { vi: string; en: string; hint: string }> = {
  jobs: { vi: 'Việc khách cần làm', en: 'Customer Jobs', hint: 'Việc chức năng, xã hội, cảm xúc khách đang cố hoàn thành.' },
  pains: { vi: 'Nỗi đau', en: 'Pains', hint: 'Điều khó chịu, rủi ro, trở ngại trước, trong, sau khi làm việc đó.' },
  gains: { vi: 'Lợi ích mong muốn', en: 'Gains', hint: 'Kết quả và lợi ích khách muốn có.' },
  products: { vi: 'Sản phẩm & dịch vụ', en: 'Products & Services', hint: 'Những gì mình đưa ra.' },
  painRelievers: { vi: 'Thuốc giảm đau', en: 'Pain Relievers', hint: 'Sản phẩm làm dịu nỗi đau nào, bằng cách nào.' },
  gainCreators: { vi: 'Tạo lợi ích', en: 'Gain Creators', hint: 'Sản phẩm tạo ra lợi ích nào, bằng cách nào.' },
};
export const vpcDataSchema = z.object({
  phanKhuc: z.string().trim().min(1).max(160),
  moTa: z.string().trim().max(600).optional(),
  ...Object.fromEntries([...VPC_PROFILE, ...VPC_MAP].map((b) => [b, items])) as Record<VpcBlock, typeof items>,
});
export type VpcData = z.infer<typeof vpcDataSchema>;

export const RECORD_KINDS = ['bmc', 'vpc'] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];
export const RECORD_SCHEMAS = { bmc: bmcDataSchema, vpc: vpcDataSchema } as const;
export const RECORD_SCHEMA_VERSION: Record<RecordKind, number> = { bmc: 1, vpc: 1 };

/** Nơi mặc định của từng loại hồ sơ trong Kho chính. */
export const RECORD_PATHS = {
  bmc: `${BRAIN_AREAS.business}/12 Business Model Canvas.md`,
  vpcDir: `${BRAIN_AREAS.business}/13 Value Proposition Canvas`,
} as const;

export interface BrainRecordMeta {
  kind: RecordKind;
  schema: number;
  revision: number;
  state: RecordState;
  approver: string | null;
  updated: string | null;
}

export interface BrainRecord<T = unknown> {
  folderId: string;
  path: string;
  title: string;
  meta: BrainRecordMeta;
  data: T;
  /** hash file lúc đọc: gửi lại khi lưu để không ghi đè bản người khác vừa sửa. */
  hash: string;
}

export const recordSaveSchema = z.object({
  folderId: z.string().trim().min(1).max(80),
  path: z.string().trim().min(1).max(400),
  hash: z.string().trim().min(1).max(128),
  data: z.unknown(),
  state: z.enum(RECORD_STATES).optional(),
});
export type RecordSaveBody = z.infer<typeof recordSaveSchema>;

export const recordCreateSchema = z.object({
  folderId: z.string().trim().min(1).max(80).default('chinh'),
  path: z.string().trim().min(1).max(400),
  kind: z.enum(RECORD_KINDS),
  title: z.string().trim().min(1).max(160),
  data: z.unknown(),
});
export type RecordCreateBody = z.infer<typeof recordCreateSchema>;

// ── Bot GenBot dựng Business Model Canvas (AIOS › Mô hình kinh doanh) ──
export interface BmcBot {
  /** id hàng bảng bots của AIOS; null = chưa có bot. */
  botId: string | null;
  genbotBotId: string | null;
  botName: string | null;
  /** "Acts as me" bên GenBot (cần để luồng Bot API gọi được MCP aios); null = không đọc được. */
  actsAsOwner: boolean | null;
}
/** fill: biến câu trả lời phỏng vấn (và Kho kiến thức) thành các ý trong 9 khối · interview: bot phỏng vấn chủ trong chat GenBot · block: làm lại/bổ sung một khối. */
export const BMC_HANDOFF_MODES = ['fill', 'interview', 'block'] as const;
export type BmcHandoffMode = (typeof BMC_HANDOFF_MODES)[number];
export const bmcHandoffSchema = z.object({
  mode: z.enum(BMC_HANDOFF_MODES),
  block: z.enum(BMC_BLOCKS).optional(),
  note: z.string().trim().max(2000).default(''),
});
export type BmcHandoffBody = z.infer<typeof bmcHandoffSchema>;
