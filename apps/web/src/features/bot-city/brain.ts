import type { GenbotBot } from '@/features/genbot/bots-api'

export type BrainTone = 'claude' | 'codex' | 'grok' | 'gemini' | 'groq' | 'other'

export interface BotBrain {
  /** Tên bộ não chính (vd: Claude Code, Codex, Grok, Gemini). */
  engine: string
  /** Phiên bản model gọn (vd: Sonnet 5.5, GPT-6.3-Astra, 4.6); null nếu mặc định/không rõ. */
  model: string | null
  /** Chuỗi ngắn gọn để hiển thị ngay trên đầu bot. */
  label: string
  /** Chuỗi đầy đủ cho tooltip. */
  fullLabel: string
  tone: BrainTone
}

export const BRAIN_BADGE: Record<BrainTone, string> = {
  claude: 'bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
  codex: 'bg-emerald-500/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300',
  grok: 'bg-slate-900/10 text-slate-800 dark:bg-slate-200/15 dark:text-slate-200',
  gemini: 'bg-blue-500/12 text-blue-800 dark:bg-blue-400/15 dark:text-blue-300',
  groq: 'bg-orange-500/12 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300',
  other: 'bg-violet-500/12 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300',
}

export const BRAIN_DOT: Record<BrainTone, string> = {
  claude: 'bg-amber-500',
  codex: 'bg-emerald-500',
  grok: 'bg-slate-700 dark:bg-slate-300',
  gemini: 'bg-blue-500',
  groq: 'bg-orange-500',
  other: 'bg-violet-500',
}

const UUID_SUFFIX = /-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const INSTANCE_MAP: Record<string, { engine: string; tone: BrainTone }> = {
  claude: { engine: 'Claude Code', tone: 'claude' },
  claudeapi: { engine: 'Claude API', tone: 'claude' },
  codex: { engine: 'Codex', tone: 'codex' },
  chatgpt: { engine: 'ChatGPT', tone: 'codex' },
  openai: { engine: 'OpenAI', tone: 'codex' },
  grok: { engine: 'Grok', tone: 'grok' },
  grokbuild: { engine: 'Grok Build', tone: 'grok' },
  xaiapi: { engine: 'Grok', tone: 'grok' },
  antigravity: { engine: 'Antigravity', tone: 'gemini' },
  gemini: { engine: 'Gemini', tone: 'gemini' },
  groq: { engine: 'Groq', tone: 'groq' },
  droid: { engine: 'Droid', tone: 'other' },
  kimi: { engine: 'Kimi', tone: 'other' },
  cursor: { engine: 'Cursor', tone: 'other' },
  githubcopilot: { engine: 'Copilot', tone: 'other' },
  opencodego: { engine: 'OpenCode', tone: 'other' },
  qwen: { engine: 'Qwen', tone: 'other' },
  deepseek: { engine: 'DeepSeek', tone: 'other' },
  hermes: { engine: 'Hermes', tone: 'other' },
  cline: { engine: 'Cline', tone: 'other' },
  pi: { engine: 'pi', tone: 'other' },
  omp: { engine: 'OMP', tone: 'other' },
  mistral: { engine: 'Mistral', tone: 'other' },
  mistralvibe: { engine: 'Mistral', tone: 'other' },
  minimax: { engine: 'MiniMax', tone: 'other' },
  minimaxcode: { engine: 'MiniMax', tone: 'other' },
  openrouter: { engine: 'OpenRouter', tone: 'other' },
  cerebras: { engine: 'Cerebras', tone: 'other' },
  devin: { engine: 'Devin', tone: 'other' },
  kiro: { engine: 'Kiro', tone: 'other' },
  commandcode: { engine: 'Command Code', tone: 'other' },
  qodercli: { engine: 'Qoder', tone: 'other' },
  musecode: { engine: 'Muse Code', tone: 'other' },
}

const DRIVER_MAP: Record<string, { engine: string; tone: BrainTone }> = {
  claudeagent: { engine: 'Claude Code', tone: 'claude' },
  codex: { engine: 'Codex', tone: 'codex' },
  grokagent: { engine: 'Grok', tone: 'grok' },
  grok: { engine: 'Grok', tone: 'grok' },
  grokbuild: { engine: 'Grok Build', tone: 'grok' },
  antigravityagent: { engine: 'Antigravity', tone: 'gemini' },
  groq: { engine: 'Groq', tone: 'groq' },
  droidagent: { engine: 'Droid', tone: 'other' },
  kimiagent: { engine: 'Kimi', tone: 'other' },
  cursoragent: { engine: 'Cursor', tone: 'other' },
  copilotagent: { engine: 'Copilot', tone: 'other' },
  opencodego: { engine: 'OpenCode', tone: 'other' },
  qwenagent: { engine: 'Qwen', tone: 'other' },
  deepseekagent: { engine: 'DeepSeek', tone: 'other' },
  hermesagent: { engine: 'Hermes', tone: 'other' },
  clineagent: { engine: 'Cline', tone: 'other' },
  piagent: { engine: 'pi', tone: 'other' },
  ompagent: { engine: 'OMP', tone: 'other' },
  mistral: { engine: 'Mistral', tone: 'other' },
  mistralvibeagent: { engine: 'Mistral', tone: 'other' },
  minimax: { engine: 'MiniMax', tone: 'other' },
  minimaxcodeagent: { engine: 'MiniMax', tone: 'other' },
  cerebras: { engine: 'Cerebras', tone: 'other' },
  devinagent: { engine: 'Devin', tone: 'other' },
  kiroagent: { engine: 'Kiro', tone: 'other' },
  commandcodeagent: { engine: 'Command Code', tone: 'other' },
  qoderagent: { engine: 'Qoder', tone: 'other' },
  musecode: { engine: 'Muse Code', tone: 'other' },
}

function inferFromModel(model: string): { engine: string; tone: BrainTone } | null {
  const m = model.toLowerCase()
  if (m.includes('claude')) return { engine: 'Claude Code', tone: 'claude' }
  if (m.includes('codex') || m.startsWith('gpt-') || m.includes('/gpt-') || /^o[134]-/.test(m)) return { engine: 'Codex', tone: 'codex' }
  if (m.includes('grok')) return { engine: 'Grok', tone: 'grok' }
  if (m.includes('gemini')) return { engine: 'Gemini', tone: 'gemini' }
  if (m.includes('deepseek')) return { engine: 'DeepSeek', tone: 'other' }
  if (m.includes('qwen')) return { engine: 'Qwen', tone: 'other' }
  if (m.includes('kimi')) return { engine: 'Kimi', tone: 'other' }
  if (m.includes('minimax')) return { engine: 'MiniMax', tone: 'other' }
  return null
}

function resolveEngine(bot: Pick<GenbotBot, 'instanceId' | 'driverKind' | 'providerName' | 'model'>): { engine: string; tone: BrainTone } | null {
  const rawInst = bot.instanceId?.trim() ?? ''
  const baseInst = rawInst.replace(UUID_SUFFIX, '').toLowerCase()
  const driver = bot.driverKind?.trim().toLowerCase() ?? ''
  const model = bot.model?.trim() ?? ''

  const matched = INSTANCE_MAP[baseInst] ?? DRIVER_MAP[driver]
  if (matched) {
    // Antigravity chạy model Gemini → hiển thị gọn "Gemini" để dễ nhận ra ngay trên đầu bot.
    if (matched.engine === 'Antigravity' && model.toLowerCase().includes('gemini')) {
      return { engine: 'Gemini', tone: 'gemini' }
    }
    return matched
  }

  const prov = bot.providerName?.trim() ?? ''
  if (prov && !prov.includes('@')) {
    const clean = prov.replace(/\s*\([^)]*\)\s*$/, '').trim()
    if (clean) return { engine: clean, tone: 'other' }
  }

  if (model) {
    const inferred = inferFromModel(model)
    if (inferred) return inferred
  }

  if (baseInst) {
    return { engine: baseInst.charAt(0).toUpperCase() + baseInst.slice(1), tone: 'other' }
  }
  return null
}

function formatShortModel(rawModel: string | undefined, modelLabel: string | undefined, engine: string): string | null {
  const raw = rawModel?.trim() ?? ''
  if (!raw) return null
  const lower = raw.toLowerCase()
  if (lower === 'auto' || lower === 'default' || lower.endsWith('-default')) return null

  let text = modelLabel?.trim() ?? ''
  if (text) {
    // Một số instance (vd OpenCode/pi) gắn tiền tố dài "ChatGPT or Codex Subscription · gpt-6.1-sol"
    const sep = text.indexOf('·')
    if (sep !== -1 && text.slice(0, sep).trim().length > 18) {
      text = text.slice(sep + 1).trim()
    }
  } else {
    // Bỏ tiền tố provider như "anthropic/" hoặc "openai-codex:"
    const stripped = raw.replace(/^[^/:]+[/:]/, '').replace(/\+priority$/i, '')
    text = prettifyModelId(stripped)
  }

  // Bỏ tên hãng lặp lại ở đầu model để nhãn không thành "Claude Code · Claude Sonnet 5.5" hay "Grok · Grok 4.6"
  const prefixes = [engine, engine.split(' ')[0] ?? ''].filter((p) => p.length >= 2)
  for (const p of prefixes) {
    const re = new RegExp(`^${escapeRegExp(p)}[\\s-]+`, 'i')
    if (re.test(text)) {
      const next = text.replace(re, '').trim()
      if (next) text = next
      break
    }
  }
  return text || null
}

function prettifyModelId(id: string): string {
  // claude-sonnet-5-5 -> Claude Sonnet 5.5; gpt-6.3-astra -> GPT-6.3 Astra; gemini-4-neon -> Gemini 4 Neon
  const parts = id.split('-')
  const out: string[] = []
  for (let i = 0; i < parts.length; i++) {
    const cur = parts[i]!
    const next = parts[i + 1]
    if (/^\d+$/.test(cur) && next && /^\d+$/.test(next) && next.length <= 2) {
      out.push(`${cur}.${next}`)
      i++
      continue
    }
    if (cur.toLowerCase() === 'gpt') out.push('GPT')
    else if (cur.toLowerCase() === 'glm') out.push('GLM')
    else if (/^\d/.test(cur)) out.push(cur)
    else out.push(cur.charAt(0).toUpperCase() + cur.slice(1))
  }
  return out.join(' ').replace(/^GPT (\d)/, 'GPT-$1')
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function formatBotBrain(
  bot: Pick<GenbotBot, 'instanceId' | 'driverKind' | 'providerName' | 'model' | 'modelLabel'>,
): BotBrain | null {
  const resolved = resolveEngine(bot)
  if (!resolved) return null
  const model = formatShortModel(bot.model, bot.modelLabel, resolved.engine)
  const label = model ? `${resolved.engine} · ${model}` : resolved.engine
  const rawFullModel = bot.modelLabel?.trim() || bot.model?.trim() || null
  const fullLabel = rawFullModel && rawFullModel.toLowerCase() !== resolved.engine.toLowerCase()
    ? `${resolved.engine} · ${rawFullModel}`
    : resolved.engine
  return { engine: resolved.engine, model, label, fullLabel, tone: resolved.tone }
}
