/**
 * Douyin API (self-hosted): the owner's own Douyin_TikTok_Download_API (github.com/Evil0ctal/Douyin_TikTok_Download_API,
 * Apache-2.0) running on this machine. Dream 100 reads Douyin channels through it for free (dtk-source.ts).
 */

import type { IntegrationDefinition, IntegrationTestResult, IntegrationValues } from '../../../src/integrations/types.js';

export async function testDtk(values: IntegrationValues, signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<IntegrationTestResult> {
  const base = (values.base_url ?? '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s]+$/.test(base)) return { ok: false, detail: 'Địa chỉ phải bắt đầu bằng http:// hoặc https://, ví dụ http://127.0.0.1:8000.' };
  const key = (values.api_key ?? '').trim();
  try {
    const res = await fetchImpl(`${base}/api/v1/auth/me`, { signal, headers: { Accept: 'application/json', ...(key ? { 'X-API-Key': key } : {}) } });
    if (res.status === 401 || res.status === 403) return { ok: false, detail: 'Dịch vụ chạy nhưng từ chối khoá API (sai khoá hoặc thiếu quyền douyin:read).' };
    if (!res.ok) return { ok: false, detail: `Dịch vụ trả lỗi HTTP ${res.status}.` };
    return { ok: true, detail: 'Đã kết nối Douyin API tự chạy. Dream 100 đọc kênh Douyin qua đây, miễn phí.', accountLabel: base };
  } catch {
    // never echo the error: it could carry request details
    return { ok: false, detail: `Không gọi được ${base}. Dịch vụ có đang chạy không (docker compose up)?` };
  }
}

export const dtkIntegration: IntegrationDefinition = {
  id: 'douyin-api',
  name: 'Douyin API (tự chạy)',
  category: 'Dữ liệu & nghiên cứu',
  description: 'Dịch vụ Douyin_TikTok_Download_API chạy trên máy bạn. Dream 100 dùng để quét kênh Douyin mỗi sáng, miễn phí. Douyin không công khai lượt xem nên video được chấm theo thích, bình luận, chia sẻ, lưu.',
  docsUrl: 'https://github.com/Evil0ctal/Douyin_TikTok_Download_API',
  authKind: 'api-key',
  setupSteps: [
    'Cài Docker Desktop, tải Douyin_TikTok_Download_API về rồi chạy docker compose up (chế độ không trình duyệt cũng được).',
    'Đăng nhập dịch vụ bằng cookie của một tài khoản Douyin PHỤ (không dùng tài khoản chính: có thể bị khoá).',
    'Tạo một API key có quyền douyin:read trong trang quản trị của dịch vụ.',
    'Nhập địa chỉ (thường là http://127.0.0.1:8000) và khoá vào đây rồi bấm Lưu & kiểm tra.',
  ],
  fields: [
    { key: 'base_url', label: 'Địa chỉ dịch vụ', kind: 'text', required: true, help: 'Ví dụ http://127.0.0.1:8000' },
    { key: 'api_key', label: 'API key', kind: 'secret', required: false, help: 'Khoá dtk_… có quyền douyin:read.' },
  ],
  test: (values, signal) => testDtk(values, signal),
  commands: [],
  agentGuide: 'Self-hosted Douyin_TikTok_Download_API. Dream 100 reads Douyin channels through it during its daily scan. Agents do not call it directly.',
};
