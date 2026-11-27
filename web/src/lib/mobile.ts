// Settings › Điện thoại: types and calls for /api/mobile/* (src/api/routes/mobile.ts).
import { apiDelete, apiPost } from './api';

export type TunnelState = 'off' | 'starting' | 'running' | 'restarting' | 'missing' | 'error';
export type DeviceScope = 'read' | 'approve' | 'reply';

export interface MobileStatus {
  enabled: boolean;
  gateway: { listening: boolean; host: string; port: number };
  tunnel: { state: TunnelState; url: string | null; error: string | null; restarts: number };
  cloud: { signedIn: boolean; account: string | null; machineId: string | null; machineLabel: string | null; lastReport: { ok: boolean; at: string; error: string | null } | null };
  devices: number;
}

export interface PairedDevice {
  id: string;
  label: string;
  scopes: DeviceScope[];
  createdAt: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
}

export const SCOPE_LABEL: Record<DeviceScope, string> = { read: 'Xem', approve: 'Duyệt', reply: 'Trả lời' };

export const TUNNEL_LABEL: Record<TunnelState, string> = {
  off: 'Đang tắt',
  starting: 'Đang mở đường hầm…',
  running: 'Đang chạy',
  restarting: 'Đường hầm rớt, đang chạy lại…',
  missing: 'Chưa cài cloudflared',
  error: 'Lỗi',
};

export const enableMobile = (label?: string) => apiPost<MobileStatus>('/mobile/enable', { confirm: true, ...(label ? { label } : {}) });
export const disableMobile = () => apiPost<MobileStatus>('/mobile/disable');
export const revokeDevice = (id: string) => apiDelete<{ ok: true }>(`/mobile/devices/${encodeURIComponent(id)}`);
