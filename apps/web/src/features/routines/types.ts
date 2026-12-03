// Hình dạng dữ liệu /api/genbot/routines (chuyển tiếp từ GenBot /api/routines).
export type RoutineSchedule =
  | { type: 'daily'; time: string; weekdays: number[] }
  | { type: 'interval'; everyMinutes: number; anchorAt?: number; weekdays?: number[]; window?: { start: string; end: string }; endsAt?: number }
  | { type: 'once'; at: number }
  | { type: 'cron'; expression: string; timeZone: string }
  | { type: 'limit_reset'; engine: string; repeat: 'once' | 'every_reset'; at: number | null }

export interface Routine {
  id: string
  name: string
  prompt: string
  target: string
  botId: string
  runOn: string
  enabled: boolean
  schedule: RoutineSchedule
  durationMinutes: number
  nextRunAt: number | null
  createdAt: number
  updatedAt: number
}

export interface RoutineRun {
  id: string
  routineId: string
  routineName: string
  prompt?: string
  botId: string
  scheduledFor: number
  status: string
  manual: boolean
  triggerSource?: string
  eventSource?: string
  createdAt: number
  startedAt?: number
  finishedAt?: number
  output?: string
  error?: string
  threadId?: string
  resultsThreadId?: string
}

export interface RoutineBot {
  id: string
  name: string
  color: string | null
  avatarUrl: string | null
}

export interface RoutinesResponse {
  routines: Routine[]
  runs: RoutineRun[]
  runLimits: { runMinutes: number; goalMinutes: number } | null
  bots: RoutineBot[]
  genbotUrl: string
}
