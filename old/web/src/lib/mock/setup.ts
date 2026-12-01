// Mock of /api/setup (first-run wizard). Registered in mock/index.ts.
import type { DoctorCheck, SetupView, WizardStepId } from '../setup';

type Handler = (params: string[], query: URLSearchParams, body: any) => unknown;

const STEPS: WizardStepId[] = ['company', 'genbot', 'team', 'zalo', 'composio'];

export function setupMockRoutes(hooks: { addBrainFolder(name: string, path: string, description: string): { id: string; name: string } }): Array<[string, string, Handler]> {
  const view: SetupView = {
    wizard: { dismissed: false, steps: Object.fromEntries(STEPS.map((s) => [s, { status: 'todo', at: null }])) as SetupView['wizard']['steps'], company: null },
    steps: STEPS,
    questions: [
      { key: 'offer', label: 'Công ty bán gì? (sản phẩm, dịch vụ chính, giá khoảng bao nhiêu)' },
      { key: 'customers', label: 'Khách chính là ai? (tuổi, nơi ở, họ cần gì)' },
      { key: 'difference', label: 'Điều gì làm công ty khác đối thủ?' },
      { key: 'voice', label: 'Khi nói chuyện với khách, công ty xưng hô và nói thế nào?' },
      { key: 'goal', label: 'Mục tiêu 3 tháng tới là gì?' },
    ],
    defaultModules: {
      seededAt: new Date().toISOString(), mode: 'fresh',
      list: ['care', 'crm', 'marketing', 'social', 'ads', 'learn', 'dream'],
      added: ['care', 'crm', 'dream'],
      pending: ['marketing', 'social', 'ads', 'learn'].map((id) => ({ id, reason: id === 'learn' || id === 'social' ? 'Cần thêm module "marketing" trước.' : 'Cần kết nối "composio" (vào trang Kết nối).' })),
    },
    enabledModules: ['care', 'crm', 'dream'],
    zaloAvailable: true,
  };
  const clone = () => JSON.parse(JSON.stringify(view)) as SetupView;
  const checks: DoctorCheck[] = [
    { id: 'node', status: 'ok', label: 'Node', message: 'v22.12.0 (cần 22 trở lên)' },
    { id: 'port.api', status: 'ok', label: 'Cổng 4380 (API)', message: 'Open AgenticOS đang chạy (bản 0.1.0)' },
    { id: 'genbot.installed', status: 'ok', label: 'GenBot', message: 'đã cài ở /Applications/GenBot.app, bản 1.4.2' },
    { id: 'genbot.harness', status: 'ok', label: 'Cổng 8799 (GenBot)', message: 'harness GenBot đang trả lời' },
    { id: 'agent.bot-cskh', status: 'warn', label: 'Bot bot-cskh', message: 'chưa nối GenBot (thiếu mã bot)', fix: 'Đội AI · Bot › thẻ bot › Sửa, điền Mã bot GenBot' },
    { id: 'tool.yt-dlp', status: 'warn', label: 'yt-dlp', message: 'chưa có; chỉ cần cho Dream 100 (không bắt buộc)', fix: 'brew install yt-dlp' },
    { id: 'tool.cloudflared', status: 'warn', label: 'cloudflared', message: 'chưa có; chỉ cần khi nối điện thoại từ xa (không bắt buộc)', fix: 'brew install cloudflared' },
  ];
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'cong-ty';
  return [
    ['GET', '/setup', () => clone()],
    ['PUT', '/setup', (_p, _q, b) => { view.wizard.dismissed = Boolean(b?.dismissed); return clone(); }],
    ['PUT', '/setup/steps/:step', ([step], _q, b) => {
      if (!STEPS.includes(step as WizardStepId)) throw new Error(`Không có bước "${step}".`);
      view.wizard.steps[step as WizardStepId] = { status: b.status, at: b.status === 'todo' ? null : new Date().toISOString() };
      return clone();
    }],
    ['POST', '/setup/company', (_p, _q, b) => {
      for (const k of ['name', 'offer', 'customers', 'difference', 'voice', 'goal']) if (!String(b?.[k] ?? '').trim()) throw new Error('Cần trả lời đủ năm câu hỏi và tên công ty.');
      const slug = fold(b.name);
      const f = hooks.addBrainFolder(b.name.trim(), `./brain/${slug}`, String(b.offer).slice(0, 200));
      view.wizard.company = { folderId: f.id, name: f.name };
      view.wizard.steps.company = { status: 'done', at: new Date().toISOString() };
      return { folder: { id: f.id, name: f.name, path: `./brain/${slug}` }, notes: ['cong-ty.md', 'giong-noi.md', 'san-pham/tong-quan.md', 'chinh-sach/README.md'], setup: clone() };
    }],
    ['GET', '/setup/doctor', () => ({ checks })],
    ['POST', '/setup/default-modules', () => ({ defaultModules: clone().defaultModules, setup: clone() })],
  ];
}
