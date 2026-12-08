// [BW] Bán hàng đa kênh của Bluewind: đơn từ TikTok Shop / Shopee / Lazada / website / cửa hàng, tồn kho theo size,
// gom khách về CRM theo số điện thoại. Tiền lưu số nguyên VND. Thời gian ISO (UTC).
import { z } from 'zod';

export const COM_CHANNEL_IDS = ['tiktokshop', 'shopee', 'lazada', 'website', 'facebook', 'pos'] as const;
export type ComChannelId = (typeof COM_CHANNEL_IDS)[number];

/** Kênh nối bằng API sàn (cần khoá ứng dụng) hay nhập tay / CSV. */
export const COM_CHANNEL_META: Record<ComChannelId, { name: string; color: string; api: boolean; docs?: string }> = {
  tiktokshop: { name: 'TikTok Shop', color: '#111111', api: true, docs: 'https://partner.tiktokshop.com/docv2' },
  shopee: { name: 'Shopee', color: '#EE4D2D', api: true, docs: 'https://open.shopee.com/documents' },
  lazada: { name: 'Lazada', color: '#0F146D', api: true, docs: 'https://open.lazada.com/apps/doc/doc' },
  website: { name: 'Website bluewind.vn', color: '#5B2B33', api: false },
  facebook: { name: 'Facebook / Messenger', color: '#1877F2', api: false },
  pos: { name: 'Cửa hàng / Zalo', color: '#4F7A5C', api: false },
};

/** Trạng thái đơn thống nhất giữa các sàn. */
export const COM_ORDER_STATUSES = ['cho-xac-nhan', 'cho-lay-hang', 'dang-giao', 'da-giao', 'hoan-tra', 'huy'] as const;
export type ComOrderStatus = (typeof COM_ORDER_STATUSES)[number];
export const COM_STATUS_LABEL: Record<ComOrderStatus, string> = {
  'cho-xac-nhan': 'Chờ xác nhận',
  'cho-lay-hang': 'Chờ lấy hàng',
  'dang-giao': 'Đang giao',
  'da-giao': 'Đã giao',
  'hoan-tra': 'Hoàn / trả',
  huy: 'Đã huỷ',
};
/** Đơn còn giữ hàng (đã trừ kho). Huỷ và hoàn thì hàng về kho. */
export const COM_ACTIVE_STATUSES: ComOrderStatus[] = ['cho-xac-nhan', 'cho-lay-hang', 'dang-giao', 'da-giao'];

export const COM_SIZES = ['35', '36', '37', '38', '39', '40'] as const;

export interface ComOrderItem {
  sku: string;
  extSkuId: string;
  name: string;
  color: string;
  size: string;
  qty: number;
  priceVnd: number;
}

export interface ComOrder {
  id: number;
  channelId: ComChannelId;
  extId: string;
  status: ComOrderStatus;
  extStatus: string;
  customerName: string;
  phone: string;
  address: string;
  province: string;
  totalVnd: number;
  shippingVnd: number;
  discountVnd: number;
  paymentMethod: string;
  cod: boolean;
  note: string;
  returnReason: string;
  contactId: number | null;
  orderedAt: string;
  updatedAt: string;
  isDemo: boolean;
  items: ComOrderItem[];
}

export interface ComOrderList {
  items: ComOrder[];
  total: number;
  counts: Record<ComOrderStatus | 'all', number>;
}

export interface ComSku {
  sku: string;
  productSlug: string;
  productName: string;
  color: string;
  size: string;
  priceVnd: number;
  stock: number;
  reorderPoint: number;
  /** Bán 14 ngày gần nhất. */
  sold14d: number;
  /** Còn đủ bán bao nhiêu ngày theo tốc độ 14 ngày (null = chưa bán). */
  daysCover: number | null;
  active: boolean;
}

/** Một dòng ma trận tồn kho: một mẫu + một màu, các ô là size. */
export interface ComInventoryRow {
  productSlug: string;
  productName: string;
  color: string;
  priceVnd: number;
  cells: ComSku[];
  totalStock: number;
  sold14d: number;
}

export interface ComChannel {
  id: ComChannelId;
  name: string;
  color: string;
  api: boolean;
  status: 'chua-noi' | 'da-noi' | 'loi';
  shopName: string;
  hasCredentials: boolean;
  /** Các ô khoá đã lưu (chỉ báo đã có, không trả giá trị). */
  savedFields: string[];
  autoSync: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  orders30d: number;
  revenue30d: number;
  docs?: string;
}

export interface ComSyncLog {
  id: number;
  channelId: ComChannelId;
  startedAt: string;
  finishedAt: string | null;
  ok: boolean;
  fetched: number;
  created: number;
  updated: number;
  error: string | null;
}

export interface ComSummary {
  today: { revenue: number; orders: number };
  d7: { revenue: number; orders: number; prevRevenue: number };
  d30: { revenue: number; orders: number; aov: number; returnRate: number };
  pending: number;
  byStatus: Record<ComOrderStatus, number>;
  /** Doanh thu theo ngày và kênh, 30 ngày (ngày giờ VN). */
  daily: Array<{ day: string } & Partial<Record<ComChannelId, number>>>;
  byChannel: Array<{ channelId: ComChannelId; orders: number; revenue: number }>;
  bySize: Array<{ size: string; qty: number }>;
  byColor: Array<{ color: string; qty: number }>;
  lowStock: ComSku[];
  topProvinces: Array<{ province: string; orders: number }>;
  repeatCustomers: number;
  newCustomers: number;
  hasDemo: boolean;
  hasData: boolean;
}

export const comOrderPatchSchema = z.object({
  status: z.enum(COM_ORDER_STATUSES).optional(),
  note: z.string().max(2000).optional(),
  returnReason: z.string().max(500).optional(),
});
export type ComOrderPatch = z.infer<typeof comOrderPatchSchema>;

export const comStockAdjustSchema = z.object({
  sku: z.string().trim().min(1).max(80),
  /** Đặt số tồn tuyệt đối (kiểm kho) hoặc cộng/trừ. */
  set: z.number().int().min(0).max(100000).optional(),
  delta: z.number().int().min(-100000).max(100000).optional(),
  reason: z.string().trim().max(200).default(''),
});
export type ComStockAdjust = z.infer<typeof comStockAdjustSchema>;

export const comSkuPatchSchema = z.object({
  reorderPoint: z.number().int().min(0).max(10000).optional(),
  priceVnd: z.number().int().min(0).max(100_000_000).optional(),
  active: z.boolean().optional(),
});

/** Khoá từng sàn. Trường để trống = giữ giá trị đã lưu. */
export const comChannelSaveSchema = z.object({
  shopName: z.string().trim().max(120).optional(),
  autoSync: z.boolean().optional(),
  fields: z.record(z.string(), z.string().max(4000)).default({}),
});
export type ComChannelSave = z.infer<typeof comChannelSaveSchema>;

/** Ô khoá mỗi sàn cần. */
export const COM_CHANNEL_FIELDS: Record<'tiktokshop' | 'shopee' | 'lazada', Array<{ key: string; label: string; secret: boolean; hint?: string }>> = {
  tiktokshop: [
    { key: 'appKey', label: 'App key', secret: false },
    { key: 'appSecret', label: 'App secret', secret: true },
    { key: 'accessToken', label: 'Access token', secret: true },
    { key: 'refreshToken', label: 'Refresh token', secret: true, hint: 'Để AIOS tự gia hạn access token' },
    { key: 'shopCipher', label: 'Shop cipher', secret: false, hint: 'Để trống: AIOS tự lấy qua API Get Authorized Shops' },
  ],
  shopee: [
    { key: 'partnerId', label: 'Partner ID', secret: false },
    { key: 'partnerKey', label: 'Partner key', secret: true },
    { key: 'shopId', label: 'Shop ID', secret: false },
    { key: 'accessToken', label: 'Access token', secret: true },
    { key: 'refreshToken', label: 'Refresh token', secret: true },
  ],
  lazada: [
    { key: 'appKey', label: 'App key', secret: false },
    { key: 'appSecret', label: 'App secret', secret: true },
    { key: 'accessToken', label: 'Access token', secret: true },
    { key: 'refreshToken', label: 'Refresh token', secret: true },
  ],
};

export const comCsvImportSchema = z.object({
  channelId: z.enum(COM_CHANNEL_IDS),
  csv: z.string().min(1).max(20_000_000),
});

export interface ComCsvResult {
  rows: number;
  orders: number;
  created: number;
  updated: number;
  skipped: Array<{ row: number; reason: string }>;
  columns: Record<string, string | null>;
}
