/**
 * Treg (https://treg.to): pay-per-call access to ~4,200 data endpoints across 140 providers (SEO,
 * social data, ad libraries, enrichment, Apify...). The owner pastes an org token in Kết nối.
 * Module-only: agents and bots can never be granted it (no commands, `moduleOnly`), and modules reach
 * it through ctx.integrations.treg() (service.ts), never through the stored values.
 */
import type { IntegrationDefinition, IntegrationTestResult, IntegrationValues } from '../types.js';
import { createTregClient, TregError, type FetchImpl } from './client.js';
import { DEFAULT_CAP_CALL_USD, DEFAULT_CAP_DAY_USD, DEFAULT_CAP_MONTH_USD, readSettings, usd } from './settings.js';

export { TREG_ID } from './service.js';

/** Checks the token with the free `GET /home` (team + balance) and the caps' format. Never throws. */
export async function testTreg(values: IntegrationValues, signal?: AbortSignal, fetchImpl?: FetchImpl): Promise<IntegrationTestResult> {
  const parsed = readSettings(values);
  if (!parsed.ok) return { ok: false, detail: parsed.detail };
  const s = parsed.settings;
  try {
    const home = await createTregClient({ token: s.token, org: s.org, fetchImpl }).home({ signal, timeoutMs: 15_000 });
    const balance = home.balanceMicro === null ? '' : ` Số dư ${usd(home.balanceMicro)}.`;
    const team = home.team ? ` team ${home.team}` : '';
    const modules = s.modules.length ? ` Module được dùng: ${s.modules.join(', ')}.` : ' Chưa cho module nào dùng.';
    return { ok: true, detail: `Đã kết nối Treg${team}.${balance}${modules}`, accountLabel: home.team || 'Treg' };
  } catch (e) {
    // TregError messages are written for the owner and never hold the token; anything else could.
    return { ok: false, detail: e instanceof TregError ? e.message : 'Không kiểm tra được kết nối Treg. Thử lại sau.' };
  }
}

export const tregIntegration: IntegrationDefinition = {
  id: 'treg',
  name: 'Treg',
  category: 'Kho dữ liệu',
  description: 'Một token gọi được khoảng 4.200 nguồn dữ liệu của 140 nhà cung cấp (SEO, số liệu YouTube, TikTok, Instagram, Reddit, thư viện quảng cáo Meta, Apify…), trả tiền theo lượt từ số dư nạp trước. Chỉ module dùng, theo trần chi bạn đặt; agent và bot không dùng được.',
  docsUrl: 'https://treg.to/integrate.md',
  authKind: 'api-key',
  moduleOnly: true,
  setupSteps: [
    'Đăng ký ở treg.to (tài khoản mới được tặng 1 USD), tạo team và nạp số dư ở Team › Billing.',
    'Tạo token của team bằng lệnh `treg org agent-new aios` (hoặc ở trang Team › API keys). Nên dùng token của team; token cá nhân thì phải nhập thêm tên team.',
    'Dán token vào ô bên dưới, đặt trần chi mỗi ngày, mỗi tháng, mỗi lượt gọi, và ghi tên các module được dùng Treg (ví dụ: dream, social, ads).',
    'Bấm Lưu & kiểm tra: app gọi thử đường xem số dư (miễn phí) rồi mới lưu.',
  ],
  fields: [
    { key: 'token', label: 'Token Treg', kind: 'secret', required: true, placeholder: 'Dán token của team', help: 'Gửi trong header X-Treg-Token. Chỉ lưu trên máy này, đã mã hoá.' },
    { key: 'org', label: 'Tên team (org)', kind: 'text', required: false, placeholder: 'để trống với token của team', help: 'Chỉ cần khi dùng token cá nhân (treg login).' },
    { key: 'cap_day_usd', label: 'Trần chi mỗi ngày (USD)', kind: 'text', required: false, placeholder: String(DEFAULT_CAP_DAY_USD), help: `Để trống = ${DEFAULT_CAP_DAY_USD} USD. Tính theo ngày giờ của máy này.` },
    { key: 'cap_month_usd', label: 'Trần chi mỗi tháng (USD)', kind: 'text', required: false, placeholder: String(DEFAULT_CAP_MONTH_USD), help: `Để trống = ${DEFAULT_CAP_MONTH_USD} USD.` },
    { key: 'cap_call_usd', label: 'Trần mỗi lượt gọi (USD)', kind: 'text', required: false, placeholder: String(DEFAULT_CAP_CALL_USD), help: `Để trống = ${DEFAULT_CAP_CALL_USD} USD. Công cụ chưa rõ giá được tính trước bằng mức này.` },
    { key: 'modules', label: 'Module được dùng Treg', kind: 'text', required: false, placeholder: 'dream, social, ads', help: 'Tên module, cách nhau bằng dấu phẩy. Để trống = chưa module nào được gọi.' },
  ],
  test: (values, signal) => testTreg(values, signal),
  commands: [],
  agentGuide: 'Not available to agents or bots. Modules call Treg server-side within the owner\'s spend caps.',
};
