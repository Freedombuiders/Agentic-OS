import { useMemo } from 'react'
import {
  KT_AGING_BUCKETS,
  KT_CADENCES,
  KT_CATEGORIES as SHARED_CATEGORIES,
  KT_REMINDER_STATUSES,
  KT_RISK_LEVELS,
  KT_ROLES,
  KT_TX_SOURCES,
  type KtAgingBucket,
  type KtCadence,
  type KtCategory,
  type KtReminderStatus,
  type KtRiskLevel,
  type KtRole,
  type KtTxSource,
} from '@aios/shared'
import { keToanI18n } from '@/i18n/ke-toan'
import { getLocale, useLocale, type Locale } from '@/lib/i18n'

function mapRecord<K extends string>(keys: readonly K[], prefix: string, locale: Locale): Record<K, string> {
  const out = {} as Record<K, string>
  for (const k of keys) {
    out[k] = keToanI18n.t(`${prefix}.${k}` as keyof typeof keToanI18n.messages, undefined, locale)
  }
  return out
}

export interface KtLabels {
  categories: { id: KtCategory; direction: string; label: string }[]
  category: Record<KtCategory, string>
  txSource: Record<KtTxSource, string>
  cadence: Record<KtCadence, string>
  role: Record<KtRole, string>
  riskLevel: Record<KtRiskLevel, string>
  aging: Record<KtAgingBucket, string>
  reminderStatus: Record<KtReminderStatus, string>
}

/** Trả về toàn bộ nhãn kế toán theo ngôn ngữ (mặc định là ngôn ngữ hiện tại). */
export function getKtLabels(locale: Locale = getLocale()): KtLabels {
  const category = mapRecord(
    SHARED_CATEGORIES.map((c) => c.id),
    'label.cat',
    locale,
  )
  return {
    categories: SHARED_CATEGORIES.map((c) => ({ id: c.id, direction: c.direction as string, label: category[c.id] })),
    category,
    txSource: mapRecord(KT_TX_SOURCES, 'label.source', locale),
    cadence: mapRecord(KT_CADENCES, 'label.cadence', locale),
    role: mapRecord(KT_ROLES, 'label.role', locale),
    riskLevel: mapRecord(KT_RISK_LEVELS, 'label.risk', locale),
    aging: mapRecord(KT_AGING_BUCKETS, 'label.aging', locale),
    reminderStatus: mapRecord(KT_REMINDER_STATUSES, 'label.reminder', locale),
  }
}

/** Hook reactive: tự cập nhật nhãn kế toán khi đổi ngôn ngữ EN/VI. */
export function useKtLabels(): KtLabels {
  const locale = useLocale()
  return useMemo(() => getKtLabels(locale), [locale])
}

export const ktCategoryLabel = (id: KtCategory, locale: Locale = getLocale()) => keToanI18n.t(`label.cat.${id}`, undefined, locale)
export const ktTxSourceLabel = (id: KtTxSource, locale: Locale = getLocale()) => keToanI18n.t(`label.source.${id}`, undefined, locale)
export const ktCadenceLabel = (id: KtCadence, locale: Locale = getLocale()) => keToanI18n.t(`label.cadence.${id}`, undefined, locale)
export const ktRoleLabel = (id: KtRole, locale: Locale = getLocale()) => keToanI18n.t(`label.role.${id}`, undefined, locale)
export const ktRiskLevelLabel = (id: KtRiskLevel, locale: Locale = getLocale()) => keToanI18n.t(`label.risk.${id}`, undefined, locale)
export const ktAgingLabel = (id: KtAgingBucket, locale: Locale = getLocale()) => keToanI18n.t(`label.aging.${id}`, undefined, locale)
export const ktReminderStatusLabel = (id: KtReminderStatus, locale: Locale = getLocale()) => keToanI18n.t(`label.reminder.${id}`, undefined, locale)
