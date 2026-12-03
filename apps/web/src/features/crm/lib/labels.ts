// Locale-aware display labels for CRM enums and default stage/source names.
import type { CrmActivityType, CrmContractStatus, CrmLifecycle } from '@aios/shared'
import { getLocale, type Locale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'

export const CRM_LIFECYCLE_LABEL: Record<CrmLifecycle, string> = {
  lead: 'Lead',
  'tiem-nang': 'Prospect',
  'khach-hang': 'Customer',
  'khach-cu': 'Past customer',
  ngung: 'Inactive',
}

export const CRM_ACTIVITY_LABEL: Record<CrmActivityType, string> = {
  'ghi-chu': 'Note',
  'goi-dien': 'Call',
  'tin-nhan': 'Message',
  email: 'Email',
  'gap-mat': 'Meeting',
  'he-thong': 'System',
}

export const CRM_CONTRACT_STATUS_LABEL: Record<CrmContractStatus, string> = {
  nhap: 'Draft',
  'da-ky': 'Signed',
  'dang-thuc-hien': 'In progress',
  'hoan-thanh': 'Completed',
  huy: 'Cancelled',
}

export function lifecycleLabel(lifecycle: CrmLifecycle, locale: Locale = getLocale()): string {
  return crmI18n.t(`lifecycle.${lifecycle}`, undefined, locale)
}

export function activityLabel(type: CrmActivityType, locale: Locale = getLocale()): string {
  return crmI18n.t(`activity.${type}`, undefined, locale)
}

export function contractStatusLabel(status: CrmContractStatus, locale: Locale = getLocale()): string {
  return crmI18n.t(`contractStatus.${status}`, undefined, locale)
}

type StageKey = 'stage.moi' | 'stage.da-lien-he' | 'stage.tu-van' | 'stage.bao-gia' | 'stage.dam-phan' | 'stage.thang' | 'stage.thua'
type SourceKey = 'source.gioi-thieu' | 'source.su-kien' | 'source.quang-cao' | 'source.tu-tim' | 'source.khac'

const DEFAULT_STAGE_KEYS: Record<string, StageKey> = {
  Mới: 'stage.moi',
  New: 'stage.moi',
  'Đã liên hệ': 'stage.da-lien-he',
  Contacted: 'stage.da-lien-he',
  'Tư vấn / Demo': 'stage.tu-van',
  'Consult / Demo': 'stage.tu-van',
  'Đã gửi báo giá': 'stage.bao-gia',
  'Quote sent': 'stage.bao-gia',
  'Thương lượng': 'stage.dam-phan',
  Negotiation: 'stage.dam-phan',
  Thắng: 'stage.thang',
  Won: 'stage.thang',
  Thua: 'stage.thua',
  Lost: 'stage.thua',
}

const DEFAULT_SOURCE_KEYS: Record<string, SourceKey> = {
  'Giới thiệu': 'source.gioi-thieu',
  Referral: 'source.gioi-thieu',
  'Sự kiện': 'source.su-kien',
  Event: 'source.su-kien',
  'Quảng cáo': 'source.quang-cao',
  Ads: 'source.quang-cao',
  'Tự tìm': 'source.tu-tim',
  Outbound: 'source.tu-tim',
  Khác: 'source.khac',
  Other: 'source.khac',
}

/** Stage label for display: untouched defaults follow active locale (EN/VI); custom renamed ones stay as typed. */
export function stageLabel(label: string, locale: Locale = getLocale()): string {
  const key = DEFAULT_STAGE_KEYS[label]
  return key ? crmI18n.t(key, undefined, locale) : label
}

/** Source label for display: untouched defaults follow active locale (EN/VI); custom ones stay as typed. */
export function sourceLabel(label: string, locale: Locale = getLocale()): string {
  const key = DEFAULT_SOURCE_KEYS[label]
  return key ? crmI18n.t(key, undefined, locale) : label
}
