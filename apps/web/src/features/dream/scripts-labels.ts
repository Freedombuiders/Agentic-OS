import type { DreamScriptStep } from '@aios/shared'
import { dreamI18n } from '@/i18n/dream'
import { useLocale, type Locale } from '@/lib/i18n'

export const STEP_LABEL: Record<DreamScriptStep, string> = { topic: 'Topic', research: 'Research', hook: 'Hook', script: 'Script' }

const STEP_KEY = {
  topic: 'script.step.topic',
  research: 'script.step.research',
  hook: 'script.step.hook',
  script: 'script.step.script',
} as const

export function getStepLabel(step: DreamScriptStep, locale?: Locale): string {
  return dreamI18n.t(STEP_KEY[step], undefined, locale)
}

export function useStepLabels(): Record<DreamScriptStep, string> {
  const locale = useLocale()
  return {
    topic: getStepLabel('topic', locale),
    research: getStepLabel('research', locale),
    hook: getStepLabel('hook', locale),
    script: getStepLabel('script', locale),
  }
}
