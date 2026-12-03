// Nhóm & gửi hàng loạt Zalo (server mount tại /api/zalo-outreach). Hợp đồng dùng chung server + web.
// Tính năng tham khảo từ ZaloCRM: danh bạ nhóm, quét thành viên, bạn bè, gửi vào nhóm theo lịch, gửi 1-1 / kết bạn hàng loạt.
import { z } from 'zod';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ dạng HH:mm');
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');

// ---------- Nhóm ----------
export interface ZgGroup {
  groupId: string;
  name: string;
  avatar: string | null;
  totalMember: number;
  isAdmin: boolean;
  /** Số thành viên đã quét được (zalo_scan_members). */
  scannedMembers: number;
  /** Lần quét gần nhất có nhóm này (ISO), null nếu chưa quét. */
  lastScannedAt: string | null;
  /** Id hội thoại chăm sóc (care_conversations) nếu đã có, để mở hộp thư. */
  conversationId: number | null;
  syncedAt: string;
}
export interface ZgLinkPreview {
  groupId: string;
  name: string;
  desc: string;
  avatar: string | null;
  totalMember: number;
  /** Nick đã ở trong nhóm này chưa. */
  joined: boolean;
}

// ---------- Bạn bè ----------
export interface ZgFriend { uid: string; name: string; zaloName: string; avatar: string | null; phone: string | null }
export interface ZgSentRequest { uid: string; name: string; avatar: string | null; message: string; sentAt: string | null }

// ---------- Quét thành viên ----------
export const ZgScanStateSchema = z.enum(['queued', 'running', 'completed', 'partial', 'failed', 'cancelled']);
export type ZgScanState = z.infer<typeof ZgScanStateSchema>;
export interface ZgScan {
  id: number;
  accountId: string;
  source: 'groups' | 'link';
  link: string | null;
  groupIds: string[];
  state: ZgScanState;
  totalGroups: number;
  scannedGroups: number;
  memberCount: number;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}
export const ZgScanCreateSchema = z.discriminatedUnion('source', [
  z.object({ accountId: z.string().min(1), source: z.literal('groups'), groupIds: z.array(z.string().min(1)).min(1).max(500) }),
  z.object({ accountId: z.string().min(1), source: z.literal('link'), link: z.string().trim().url('Dán link nhóm Zalo (https://zalo.me/g/...)') }),
]);
export type ZgScanCreate = z.infer<typeof ZgScanCreateSchema>;

/** Một người quét được, gộp theo uid (một người có thể ở nhiều nhóm). */
export interface ZgMember {
  uid: string;
  name: string;
  zaloName: string;
  avatar: string | null;
  isFriend: boolean;
  /** Là trưởng/phó ở ít nhất một nhóm đã quét. */
  isAdmin: boolean;
  groups: { id: string; name: string }[];
  /** Đã có trong CRM (crm_contacts.external_id = 'zalo:<uid>'). */
  inCrm: boolean;
  lastSeen: string;
}
/** Bộ lọc thành viên (query string của GET /members và /members/export.csv). */
export const ZgMemberFilterSchema = z.object({
  accountId: z.string().min(1),
  groupId: z.string().optional(),
  q: z.string().optional(),
  friend: z.enum(['all', 'yes', 'no']).default('all'),
  admin: z.enum(['all', 'yes', 'no']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(50),
});
export type ZgMemberFilter = z.infer<typeof ZgMemberFilterSchema>;
export interface ZgMemberPage { members: ZgMember[]; total: number }

export const ZgToCrmSchema = z.object({
  accountId: z.string().min(1),
  uids: z.array(z.string().min(1)).min(1).max(5000),
  /** Gắn thẻ CRM thêm (ngoài thẻ "zalo-nhom"). */
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
});
export type ZgToCrm = z.infer<typeof ZgToCrmSchema>;
export interface ZgToCrmResult { created: number; skipped: number }

// ---------- Ảnh dùng trong chiến dịch ----------
export interface ZgMedia { id: string; filename: string; mime: string; size: number; url: string }

// ---------- Gửi vào nhóm theo lịch ----------
export const ZgScheduleKindSchema = z.enum(['now', 'once', 'daily', 'weekly']);
export type ZgScheduleKind = z.infer<typeof ZgScheduleKindSchema>;
export const ZgBroadcastStateSchema = z.enum(['draft', 'active', 'paused', 'completed', 'cancelled']);
export type ZgBroadcastState = z.infer<typeof ZgBroadcastStateSchema>;

export const ZgGroupBroadcastInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Đặt tên chiến dịch').max(120),
    accountId: z.string().min(1),
    text: z.string().max(4000).default(''),
    mediaIds: z.array(z.string()).max(12).default([]),
    mentionAll: z.boolean().default(false),
    groupIds: z.array(z.string().min(1)).min(1, 'Chọn ít nhất một nhóm').max(300),
    scheduleKind: ZgScheduleKindSchema.default('now'),
    /** ISO, bắt buộc khi scheduleKind='once'. */
    runAt: z.string().datetime().nullable().default(null),
    /** Giờ VN, bắt buộc khi daily/weekly. */
    timesOfDay: z.array(hhmm).max(12).default([]),
    /** 0=CN..6=T7, bắt buộc khi weekly. */
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    endDate: ymd.nullable().default(null),
    minDelaySec: z.number().int().min(5).max(3600).default(20),
    maxDelaySec: z.number().int().min(5).max(3600).default(45),
    /** true = lưu và bật luôn (now: chạy ngay). */
    activate: z.boolean().default(false),
  })
  .refine((v) => v.text.trim() !== '' || v.mediaIds.length > 0, { message: 'Nhập nội dung hoặc chọn ảnh', path: ['text'] })
  .refine((v) => v.minDelaySec <= v.maxDelaySec, { message: 'Nghỉ tối thiểu phải ≤ tối đa', path: ['minDelaySec'] })
  .refine((v) => v.scheduleKind !== 'once' || !!v.runAt, { message: 'Chọn thời điểm gửi', path: ['runAt'] })
  .refine((v) => !(v.scheduleKind === 'daily' || v.scheduleKind === 'weekly') || v.timesOfDay.length > 0, { message: 'Chọn ít nhất một giờ gửi', path: ['timesOfDay'] })
  .refine((v) => v.scheduleKind !== 'weekly' || v.daysOfWeek.length > 0, { message: 'Chọn ngày trong tuần', path: ['daysOfWeek'] });
export type ZgGroupBroadcastInput = z.input<typeof ZgGroupBroadcastInputSchema>;

export interface ZgGroupBroadcast {
  id: number;
  name: string;
  accountId: string;
  text: string;
  media: ZgMedia[];
  mentionAll: boolean;
  groups: { id: string; name: string }[];
  scheduleKind: ZgScheduleKind;
  runAt: string | null;
  timesOfDay: string[];
  daysOfWeek: number[];
  endDate: string | null;
  minDelaySec: number;
  maxDelaySec: number;
  state: ZgBroadcastState;
  nextRunAt: string | null;
  lastRunAt: string | null;
  /** Lượt gần nhất (tóm tắt) nếu có. */
  lastRun: ZgRun | null;
  createdAt: string;
}
export const ZgRunStateSchema = z.enum(['pending', 'running', 'completed', 'partial', 'failed', 'skipped', 'cancelled']);
export type ZgRunState = z.infer<typeof ZgRunStateSchema>;
export interface ZgRun {
  id: number;
  broadcastId: number;
  scheduledFor: string;
  triggeredBy: 'schedule' | 'manual';
  state: ZgRunState;
  total: number;
  sent: number;
  failed: number;
  skipReason: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}
export interface ZgRunTarget { groupId: string; groupName: string; state: 'pending' | 'sent' | 'failed' | 'skipped'; error: string | null; sentAt: string | null }
export interface ZgGroupBroadcastDetail { item: ZgGroupBroadcast; runs: ZgRun[] }
export interface ZgRunDetail { run: ZgRun; targets: ZgRunTarget[] }

// ---------- Gửi 1-1 / kết bạn hàng loạt ----------
export const ZgCampaignKindSchema = z.enum(['message', 'friend_request']);
export type ZgCampaignKind = z.infer<typeof ZgCampaignKindSchema>;

/** Người nhận: uid (từ quét nhóm/bạn bè), SĐT, hoặc lấy thẳng từ kết quả quét. */
export const ZgRecipientsSchema = z.object({
  uids: z.array(z.string().min(1)).max(10000).default([]),
  /** Mỗi dòng một SĐT (có thể kèm tên sau dấu phẩy: "0901234567, Lan"). */
  phones: z.array(z.string().trim().min(1)).max(10000).default([]),
  /** Lấy mọi thành viên đã quét của các nhóm này (rỗng = bỏ qua). */
  fromScanGroupIds: z.array(z.string()).max(500).default([]),
  /** Chỉ lấy người chưa là bạn (khi dùng fromScanGroupIds). */
  onlyNonFriends: z.boolean().default(false),
});
export type ZgRecipients = z.input<typeof ZgRecipientsSchema>;

const campaignBase = {
  name: z.string().trim().min(1, 'Đặt tên chiến dịch').max(120),
  kind: ZgCampaignKindSchema,
  accountId: z.string().min(1),
  /** {ten} = tên người nhận. Lời mời kết bạn tối đa 150 ký tự. */
  text: z.string().max(2000).default(''),
  mediaIds: z.array(z.string()).max(12).default([]),
  windowStart: hhmm.default('08:00'),
  windowEnd: hhmm.default('21:00'),
  dailyCap: z.number().int().min(1).max(500).default(30),
  minDelaySec: z.number().int().min(15).max(3600).default(60),
  maxDelaySec: z.number().int().min(15).max(7200).default(180),
  skipFriends: z.boolean().default(true),
};
export const ZgCampaignInputSchema = z
  .object({ ...campaignBase, recipients: ZgRecipientsSchema.default({ uids: [], phones: [], fromScanGroupIds: [], onlyNonFriends: false }), activate: z.boolean().default(false) })
  .refine((v) => v.kind === 'friend_request' || v.text.trim() !== '' || v.mediaIds.length > 0, { message: 'Nhập nội dung tin', path: ['text'] })
  .refine((v) => v.kind === 'message' || v.text.length <= 150, { message: 'Lời mời kết bạn tối đa 150 ký tự', path: ['text'] })
  .refine((v) => v.minDelaySec <= v.maxDelaySec, { message: 'Nghỉ tối thiểu phải ≤ tối đa', path: ['minDelaySec'] })
  .refine((v) => v.windowStart < v.windowEnd, { message: 'Giờ bắt đầu phải trước giờ kết thúc', path: ['windowStart'] });
export type ZgCampaignInput = z.input<typeof ZgCampaignInputSchema>;
/** PATCH: chỉ sửa thiết lập (không đổi kind/nick/người nhận). */
export const ZgCampaignPatchSchema = z.object({
  name: campaignBase.name.optional(),
  text: z.string().max(2000).optional(),
  mediaIds: z.array(z.string()).max(12).optional(),
  windowStart: hhmm.optional(),
  windowEnd: hhmm.optional(),
  dailyCap: z.number().int().min(1).max(500).optional(),
  minDelaySec: z.number().int().min(15).max(3600).optional(),
  maxDelaySec: z.number().int().min(15).max(7200).optional(),
  skipFriends: z.boolean().optional(),
});
export type ZgCampaignPatch = z.infer<typeof ZgCampaignPatchSchema>;

export interface ZgCampaign {
  id: number;
  name: string;
  kind: ZgCampaignKind;
  accountId: string;
  text: string;
  media: ZgMedia[];
  windowStart: string;
  windowEnd: string;
  dailyCap: number;
  minDelaySec: number;
  maxDelaySec: number;
  skipFriends: boolean;
  state: ZgBroadcastState;
  pausedReason: string | null;
  nextSendAt: string | null;
  counts: { total: number; pending: number; sent: number; failed: number; skipped: number; sentToday: number };
  createdAt: string;
}
export interface ZgCampaignTarget { id: number; uid: string | null; phone: string | null; name: string; state: 'pending' | 'sent' | 'failed' | 'skipped'; error: string | null; sentAt: string | null }
export interface ZgCampaignDetail { item: ZgCampaign; targets: ZgCampaignTarget[]; targetsTotal: number }
export interface ZgAddTargetsResult { added: number; duplicate: number }
