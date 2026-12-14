import {
  KANE_ANGLE_LABELS as VI_ANGLE_LABELS,
  KANE_DOWN_LABELS as VI_DOWN_LABELS,
  KANE_EOV_LABELS as VI_EOV_LABELS,
  KANE_FORMAT_STATUS_LABELS as VI_FORMAT_STATUS_LABELS,
  KANE_HYPOTHESIS_LABELS as VI_HYPOTHESIS_LABELS,
  KANE_MEDIA_LABELS as VI_MEDIA_LABELS,
  KANE_PLATFORM_LABELS,
  KANE_SCORE_LABELS as VI_SCORE_LABELS,
  KANE_STAGE_LABELS as VI_STAGE_LABELS,
  KANE_TIER_LABELS,
  KANE_UP_LABELS as VI_UP_LABELS,
  KANE_VIDEO_MODE_LABELS as VI_VIDEO_MODE_LABELS,
  type KaneAngle,
  type KaneEov,
  type KaneFormatStatus,
  type KaneHypothesisStatus,
  type KaneMedia,
  type KaneStage,
  type KaneVideoMode,
} from '@aios/shared'
import { getLocale, useLocale, type Locale } from '@/lib/i18n'

/** English UI labels (the shared package keeps the Vietnamese ones used by the server and bots). */
export const KANE_STAGE_LABELS: Record<KaneStage, string> = {
  working: 'GenBot working', review: 'Needs review', approved: 'Approved · ready to post', published: 'Posted · measuring', ranked: 'Ranked', discarded: 'Discarded',
}
export const KANE_FORMAT_STATUS_LABELS: Record<KaneFormatStatus, string> = { confirmed: 'Confirmed', watching: 'Watching', trend: 'Trend' }
export const KANE_MEDIA_LABELS: Record<KaneMedia, string> = { short: 'Short video', long: 'Long YouTube', post: 'Post' }
export const KANE_UP_LABELS = { cleverness: 'Clever', absurdity: 'Absurd / surprising', perspective: 'New perspective', connection: 'Viewer connection', tension: 'Tension' } as const
export const KANE_DOWN_LABELS = { overBranding: 'Over-branding', overProduction: 'Over-production', stock: 'Stock footage', standardized: 'Standardized look' } as const
export const KANE_HYPOTHESIS_LABELS: Record<KaneHypothesisStatus, string> = { 'gia-thuyet': 'Hypothesis', 'dang-thu': 'Testing', 'da-kiem-chung': 'Verified', 'bi-bac-bo': 'Rejected' }
export const KANE_EOV_LABELS: Record<KaneEov, string> = {
  aha: 'Aha', curiosity: 'Curiosity', perspective: 'New perspective', clarity: 'Clarity', inspiration: 'Inspiration', validation: 'Validation',
  belonging: 'Belonging', satisfaction: 'Satisfaction', 'gut-punch': 'Gut punch', calm: 'Calm', urgency: 'Urgency', excitement: 'Excitement', confidence: 'Confidence',
}
export const KANE_ANGLE_LABELS: Record<KaneAngle, string> = { money: 'Money', time: 'Time', status: 'Status', fear: 'Fear', curiosity: 'Curiosity' }
export const KANE_SCORE_LABELS = {
  first3s: 'First 3 seconds', generalist: 'Generalist angle', connection: 'Viewer connection', tension: 'Tension',
  cleverness: 'Clever', novelty: 'Surprise', eov: 'Clear emotion', cta: 'Non-pushy CTA',
} as const
export const KANE_VIDEO_MODE_LABELS: Record<KaneVideoMode, string> = {
  studio: 'Video Studio (auto-built)',
  'self-shot': 'Self-shot · bot prepares scene & voice',
  flow: 'Google Flow via "Acts as me" bot',
  ghost: 'Talking Head Editor · you upload footage',
  viral: 'Viral Shorts (master prompt)',
  higgsfield: 'Higgsfield AI (OAuth MCP · cinematic video)',
  topview: 'TopView AI (OAuth MCP · UGC avatar & ads)',
  none: 'No video (text post)',
}

const EN_LABELS = {
  stage: KANE_STAGE_LABELS,
  formatStatus: KANE_FORMAT_STATUS_LABELS,
  media: KANE_MEDIA_LABELS,
  up: KANE_UP_LABELS,
  down: KANE_DOWN_LABELS,
  hypothesis: KANE_HYPOTHESIS_LABELS,
  eov: KANE_EOV_LABELS,
  angle: KANE_ANGLE_LABELS,
  score: KANE_SCORE_LABELS,
  videoMode: KANE_VIDEO_MODE_LABELS,
  tier: KANE_TIER_LABELS,
  platform: KANE_PLATFORM_LABELS,
}

const VI_LABELS = {
  stage: VI_STAGE_LABELS,
  formatStatus: VI_FORMAT_STATUS_LABELS,
  media: VI_MEDIA_LABELS,
  up: VI_UP_LABELS,
  down: VI_DOWN_LABELS,
  hypothesis: VI_HYPOTHESIS_LABELS,
  eov: VI_EOV_LABELS,
  angle: VI_ANGLE_LABELS,
  score: VI_SCORE_LABELS,
  videoMode: VI_VIDEO_MODE_LABELS,
  tier: KANE_TIER_LABELS,
  platform: KANE_PLATFORM_LABELS,
}

export function getKaneLabels(locale: Locale = getLocale()) {
  return locale === 'vi' ? VI_LABELS : EN_LABELS
}

export function useKaneLabels() {
  const locale = useLocale()
  return getKaneLabels(locale)
}
