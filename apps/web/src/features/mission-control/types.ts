import type { CrmStats } from '@aios/shared'

export interface McOverview {
  days: number
  generatedAt: string
  crm: CrmStats | null
  finance: { cashVnd: number | null; cashChangePct: number | null; revenueVnd: number; revenuePrevVnd: number; revenuePrevMtdVnd?: number; costVnd: number; profitVnd: number; runwayMonths: number | null; monthly: { month: string; revenueVnd: number; costVnd: number; profitVnd: number }[] } | null
  receivables: { totalVnd: number; overdueVnd: number; buckets: { id: string; label: string; amountVnd: number; count: number }[] } | null
  care: { byStatus: { status: string; n: number }[]; needsHuman: number; byMode: { mode: string; n: number }[]; threads: number }
  content: { byStage: { stage: string; n: number }[]; dream: { videos: number; channels: number; topRatio: number | null; top: { title: string; views: number | null; ratio: number | null; url: string }[] } }
  social: { platforms: { platform: string; channels: number; followers: number; views: number; reach: number }[]; viewsByDay: { day: string; views: number }[] }
  ai: { runsByDay: { day: string; ok: number; fail: number }[]; runsInPeriod: number; runsToday: number; failedInPeriod: number; topBots: { name: string; runs: number }[]; tasksByStatus: { status: string; n: number }[]; tasksByKind: { kind: string; n: number }[] }
  agents?: {
    summary: {
      active: number; total: number; runs: number; prevRuns: number; successRate: number | null; prevSuccessRate: number | null
      minutesSaved: number; valueSavedVnd: number; wonVnd: number; wonCount: number; openVnd: number
      tasksDone: number; tasksTotal: number; hourlyVnd: number; successByDay: { day: string; rate: number | null; runs: number }[]
    }
    list: McAgent[]
  }
  brain: { notes: number; folders: number }
  subscriptions: { count: number; monthlyUsd: number }
}

export interface McAgent {
  id: string
  name: string
  role: string
  paused: boolean
  runs: number
  ok: number
  successRate: number | null
  prevRuns: number
  prevSuccessRate: number | null
  chars: number
  tasks: { total: number; done: number; pending: number; failed: number }
  wonCount: number
  wonVnd: number
  openCount: number
  openVnd: number
  minutesSaved: number
  valueSavedVnd: number
  lastAt: string | null
}
