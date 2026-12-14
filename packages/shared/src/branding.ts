// Tên hiển thị của app (sidebar, tiêu đề tab, trang đăng nhập…). Cài đặt chung của AIOS, lưu ở bảng settings (SQLite).
import { z } from 'zod';

/** Tên dùng khi chủ chưa đặt tên riêng. */
export const DEFAULT_APP_NAME = 'Founder OS';
export const APP_NAME_MAX = 60;

export const brandingSchema = z.object({
  appName: z.string(),
  /** true khi chưa đặt tên riêng (đang dùng DEFAULT_APP_NAME). */
  isDefault: z.boolean(),
});
export type Branding = z.infer<typeof brandingSchema>;

/** PUT /api/branding: chuỗi rỗng hoặc null = trả về tên mặc định. */
export const brandingUpdateSchema = z.object({
  appName: z.string().trim().max(APP_NAME_MAX).nullable(),
});
export type BrandingUpdate = z.infer<typeof brandingUpdateSchema>;
