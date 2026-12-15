import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AgentTask,
  BotFeedbackStatus,
  BotLearningHealthReport,
  BotLearningOverview,
  BotLearningProposal,
} from '@aios/shared'
import { api } from '@/lib/api'

const QK = ['bot-learning'] as const

export const useLearningOverview = (status: BotFeedbackStatus | 'all' = 'open', days = 30) =>
  useQuery({
    queryKey: [...QK, 'overview', status, days],
    queryFn: () => api<BotLearningOverview>(`/bot-learning/overview?status=${status}&days=${days}`),
  })

export function useRunLearningScan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (windowDays: number = 30) =>
      api<{ health: BotLearningHealthReport }>('/bot-learning/scan', {
        method: 'POST',
        body: JSON.stringify({ windowDays }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: QK })
    },
  })
}

export function useDecideLearningProposal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, decision }: { id: number; decision: 'apply' | 'dismiss' }) =>
      api<{ proposal: BotLearningProposal }>(`/bot-learning/proposals/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: QK })
      void qc.invalidateQueries({ queryKey: ['brain'] })
      void qc.invalidateQueries({ queryKey: ['connections'] })
    },
  })
}

export function useUpdateFeedbackStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: BotFeedbackStatus }) =>
      api(`/bot-learning/feedbacks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: QK })
    },
  })
}

export function useDispatchLearning() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ botId, note }: { botId: string; note?: string }) =>
      api<{ task: AgentTask }>('/bot-learning/dispatch', {
        method: 'POST',
        body: JSON.stringify({ botId, note: note ?? '' }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['agent-tasks'] })
    },
  })
}

export function useCreateLearningRoutine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ genbotBotId, schedule, name }: { genbotBotId: string; schedule?: string; name?: string }) =>
      api<{ ok: boolean }>('/bot-learning/routine', {
        method: 'POST',
        body: JSON.stringify({ genbotBotId, schedule, name }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['genbot', 'routines'] })
    },
  })
}
