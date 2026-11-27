// First-run wizard: types for /api/setup and the texts the steps show (src/setup/wizard.ts on the server).
export type WizardStepId = 'company' | 'genbot' | 'team' | 'zalo' | 'composio';
export type WizardStepStatus = 'todo' | 'done' | 'skipped';

export interface SetupView {
  wizard: {
    dismissed: boolean;
    steps: Record<WizardStepId, { status: WizardStepStatus; at: string | null; note?: string }>;
    company: { folderId: string; name: string } | null;
  };
  steps: WizardStepId[];
  questions: { key: 'offer' | 'customers' | 'difference' | 'voice' | 'goal'; label: string }[];
  defaultModules: { seededAt: string | null; mode: 'fresh' | 'existing' | null; list: string[]; added: string[]; pending: { id: string; reason: string }[] };
  enabledModules: string[];
  zaloAvailable: boolean;
}

export interface DoctorCheck {
  id: string;
  status: 'ok' | 'warn' | 'fail' | 'skip';
  label: string;
  message: string;
  fix?: string;
}

export const STEP_TITLES: Record<WizardStepId, { title: string; optional: boolean; summary: string }> = {
  company: { title: 'Brain cho công ty đầu tiên', optional: false, summary: 'Trả lời năm câu hỏi; AIOS tạo thư mục ghi chú cho công ty.' },
  genbot: { title: 'Nối GenBot và kiểm tra', optional: false, summary: 'Mỗi agent là một bot GenBot. Kiểm bằng doctor.' },
  team: { title: 'Cài đội ba bot', optional: false, summary: 'Bot CSKH, Bot Nội dung, Bot Trợ lý, đọc brain công ty.' },
  zalo: { title: 'Zalo và quét QR', optional: true, summary: 'Tuỳ chọn. Đọc điều kiện trước khi cài.' },
  composio: { title: 'Nối Composio', optional: true, summary: 'Tuỳ chọn. Cần cho Facebook, quảng cáo, Gmail.' },
};

/** The team pack the wizard installs (teams/agenticos-doi-mac-dinh). */
export const DEFAULT_TEAM = 'agenticos-doi-mac-dinh';

/** Same wording as src/modules/license-consent.ts consentNotice() for zalo. */
export const ZALO_NOTICE: string[] = [
  'Module Zalo theo giấy phép AGPL-3.0-only, khác giấy phép MIT của phần lõi.',
  'Nếu bạn phát hành lại hoặc cho người khác dùng một bản đã sửa của module này qua mạng, bạn phải cung cấp mã nguồn của module đó theo AGPL.',
  'Module Zalo dùng thư viện không chính thức (zca-js) để đăng nhập nick Zalo cá nhân bằng QR. Zalo không hỗ trợ cách này: nick có thể bị hạn chế hoặc bị khoá, nhất là khi gửi nhiều tin. Hãy dùng một nick bạn chấp nhận rủi ro.',
];

export const MODULE_NAMES: Record<string, string> = {
  care: 'Chăm sóc khách hàng', crm: 'Khách hàng', marketing: 'Marketing', social: 'Kênh mạng xã hội', ads: 'Quảng cáo', learn: 'Bài học', dream: 'Dream 100',
};

/** Steps still waiting (neither done nor skipped). */
export function openSteps(v: SetupView): WizardStepId[] {
  return v.steps.filter((s) => v.wizard.steps[s].status === 'todo' && (s !== 'zalo' || v.zaloAvailable));
}
