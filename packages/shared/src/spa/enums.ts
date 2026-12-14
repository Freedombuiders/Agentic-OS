import { z } from 'zod';

/** Mọi export của module spa đều mang tiền tố Spa để không đụng tên với phần còn lại của AIOS. */
export const SpaOrderStatus = z.enum(['nhap', 'cho_thanh_toan', 'ghi_no', 'da_thanh_toan', 'huy']);
export type SpaOrderStatus = z.infer<typeof SpaOrderStatus>;

export const SpaOrderKind = z.enum(['ban', 'tru_buoi']);
export type SpaOrderKind = z.infer<typeof SpaOrderKind>;

export const SpaOrderLineKind = z.enum(['dich_vu', 'san_pham', 'goi_lieu_trinh', 'the_tra_truoc', 'tru_buoi']);
export type SpaOrderLineKind = z.infer<typeof SpaOrderLineKind>;

export const SpaApptStatus = z.enum(['chua_xac_nhan', 'xac_nhan', 'da_den', 'khong_den', 'huy', 'dat_online']);
export type SpaApptStatus = z.infer<typeof SpaApptStatus>;

export const SpaApptKind = z.enum(['cham_soc', 'lieu_trinh', 'dieu_tri', 'mac_dinh']);
export type SpaApptKind = z.infer<typeof SpaApptKind>;

export const SpaPayMethod = z.enum([
  'tien_mat', 'chuyen_khoan', 'the_atm', 'visa_master', 'momo', 'mpos',
  'payon_qr', 'payoo', 'payoo_qr', 'tk_thuong', 'tk_tra_truoc', 'khac',
]);
export type SpaPayMethod = z.infer<typeof SpaPayMethod>;

export const SpaProductKind = z.enum(['ban', 'tieu_hao', 'thuoc']);
export type SpaProductKind = z.infer<typeof SpaProductKind>;

export const SpaUnit = z.enum(['hop', 'chai', 'lo', 'cai', 'vien', 'ml', 'mg', 'lit', 'kg', 'typ']);
export type SpaUnit = z.infer<typeof SpaUnit>;

export const SpaStaffRole = z.enum(['ke_toan', 'ktv', 'marketing', 'tu_van']);
export type SpaStaffRole = z.infer<typeof SpaStaffRole>;

export const SpaCardStatus = z.enum(['active', 'done', 'expired', 'revoked']);
export type SpaCardStatus = z.infer<typeof SpaCardStatus>;

export const SpaStockDocKind = z.enum(['nhap', 'xuat', 'kiem_ke']);
export type SpaStockDocKind = z.infer<typeof SpaStockDocKind>;

/** Tiền luôn là số nguyên đồng. Dùng cho mọi trường tiền để chặn số thực lọt vào. */
export const SpaMoney = z.number().int();
