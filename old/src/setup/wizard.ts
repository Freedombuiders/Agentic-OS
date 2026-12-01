// First-run wizard (web /setup): five steps, each skippable and re-doable from Cài đặt.
//   1 company  — a brain for the first company from five questions
//   2 genbot   — connect GenBot bots, checked with `aios doctor`
//   3 team     — install the three-bot team pack (teams/agenticos-doi-mac-dinh)
//   4 zalo     — optional: add the zalo module after the AGPL / nick-ban notice, then scan the QR
//   5 composio — optional: Composio key (unlocks marketing, ads, social and the default modules waiting for it)
// The server keeps only what was done or skipped; the steps themselves call the normal routes.
import fs from 'node:fs';
import path from 'node:path';
import type { DB } from '../core/db.js';

export const WIZARD_STEPS = ['company', 'genbot', 'team', 'zalo', 'composio'] as const;
export type WizardStepId = (typeof WIZARD_STEPS)[number];
export type WizardStepStatus = 'todo' | 'done' | 'skipped';

export interface WizardState {
  /** the owner closed the wizard (it no longer opens by itself from Hôm nay) */
  dismissed: boolean;
  steps: Record<WizardStepId, { status: WizardStepStatus; at: string | null; note?: string }>;
  /** the brain folder made by step 1, used to prefill the team pack */
  company: { folderId: string; name: string } | null;
}

const KEY = 'setup.wizard';

export function emptyWizard(): WizardState {
  const steps = Object.fromEntries(WIZARD_STEPS.map((s) => [s, { status: 'todo', at: null }])) as WizardState['steps'];
  return { dismissed: false, steps, company: null };
}

export function readWizard(db: DB): WizardState {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(KEY) as { value: string } | undefined;
  const base = emptyWizard();
  if (!row) return base;
  try {
    const saved = JSON.parse(row.value) as Partial<WizardState>;
    return { dismissed: Boolean(saved.dismissed), steps: { ...base.steps, ...(saved.steps ?? {}) }, company: saved.company ?? null };
  } catch {
    return base;
  }
}

export function writeWizard(db: DB, state: WizardState): WizardState {
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(KEY, JSON.stringify(state));
  return state;
}

export function setStep(db: DB, step: WizardStepId, status: WizardStepStatus, note?: string, now = new Date()): WizardState {
  const s = readWizard(db);
  s.steps[step] = { status, at: status === 'todo' ? null : now.toISOString(), ...(note ? { note } : {}) };
  return writeWizard(db, s);
}

// ------------------------------------------------------------------ step 1: company brain

export interface CompanyAnswers {
  name: string;
  /** 1. Công ty bán gì */
  offer: string;
  /** 2. Khách chính là ai */
  customers: string;
  /** 3. Khác đối thủ ở đâu */
  difference: string;
  /** 4. Giọng nói với khách */
  voice: string;
  /** 5. Mục tiêu 3 tháng tới */
  goal: string;
}

export const COMPANY_QUESTIONS: { key: Exclude<keyof CompanyAnswers, 'name'>; label: string }[] = [
  { key: 'offer', label: 'Công ty bán gì? (sản phẩm, dịch vụ chính, giá khoảng bao nhiêu)' },
  { key: 'customers', label: 'Khách chính là ai? (tuổi, nơi ở, họ cần gì)' },
  { key: 'difference', label: 'Điều gì làm công ty khác đối thủ?' },
  { key: 'voice', label: 'Khi nói chuyện với khách, công ty xưng hô và nói thế nào?' },
  { key: 'goal', label: 'Mục tiêu 3 tháng tới là gì?' },
];

/** Vietnamese-safe slug for the folder id ("Trà Sen Việt" -> "tra-sen-viet"). */
export function companySlug(name: string): string {
  const s = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return s || 'cong-ty';
}

/** ./brain/<slug>, with -2, -3… when the folder already exists. Relative to the repo root. */
export function companyFolder(rootDir: string, name: string): { rel: string; abs: string; slug: string } {
  const base = companySlug(name);
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const rel = `./brain/${slug}`;
    const abs = path.resolve(rootDir, rel);
    if (!fs.existsSync(abs)) return { rel, abs, slug };
  }
}

const line = (v: string) => v.trim().replace(/\r\n/g, '\n');

/** The notes step 1 writes. Paths match what the team pack's bots read (giong-noi.md, san-pham/**). */
export function companyNotes(a: CompanyAnswers, today: string): { path: string; content: string }[] {
  const fm = (title: string, type: string) => `---\ntitle: ${JSON.stringify(title)}\ntype: ${type}\ncreated: ${today}\nnguon: trinh-thiet-lap\n---\n\n`;
  return [
    {
      path: 'cong-ty.md',
      content:
        fm(a.name, 'cong-ty') +
        `# ${a.name}\n\n## Bán gì\n\n${line(a.offer)}\n\n## Khách chính\n\n${line(a.customers)}\n\n## Khác đối thủ ở đâu\n\n${line(a.difference)}\n\n` +
        `## Mục tiêu 3 tháng tới\n\n${line(a.goal)}\n\nXem thêm: [[giong-noi]], [[san-pham/tong-quan]].\n`,
    },
    { path: 'giong-noi.md', content: fm('Giọng nói', 'giong-noi') + `# Giọng nói của ${a.name}\n\n${line(a.voice)}\n` },
    { path: 'san-pham/tong-quan.md', content: fm('Sản phẩm', 'san-pham') + `# Sản phẩm và dịch vụ\n\n${line(a.offer)}\n\nThêm mỗi sản phẩm một ghi chú trong thư mục này.\n` },
    { path: 'chinh-sach/README.md', content: fm('Chính sách', 'chinh-sach') + '# Chính sách\n\nGhi đổi trả, giao hàng, bảo hành ở đây, mỗi chính sách một ghi chú.\n' },
  ];
}
