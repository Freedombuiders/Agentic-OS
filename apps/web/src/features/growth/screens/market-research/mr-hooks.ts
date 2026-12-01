// Hook dùng chung của màn Market Research: dữ liệu gom sẵn, hồ sơ đang mở (?id=), đổi chặng khách đăng ký.
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import type { GrowthRecord } from '@aios/shared'
import { useGrowthActions, useGrowthDb } from '../../growth-api'
import { useConfirm } from '../../ui/common'
import { today } from '../../lib/format'
import { MR_INTAKE_LABEL } from '../../domain/market-research-data'
import { briefOf, currentCriteria, profileName } from '../../domain/market-research'

/** Hồ sơ đang mở nằm ở ?id= (cùng tab=market-research). */
export function useOpenProfile() {
  const [params, setParams] = useSearchParams()
  const id = params.get('id') ?? ''
  const open = (next: string, sub?: string) =>
    setParams(
      (p) => {
        const q = new URLSearchParams(p)
        if (next) q.set('id', next)
        else q.delete('id')
        if (sub) q.set('sub', sub)
        return q
      },
      { replace: false },
    )
  return { id, open, close: () => open('') }
}

/** Dữ liệu gom sẵn cho mọi tab. */
export function useMr() {
  const db = useGrowthDb()
  const actions = useGrowthActions()
  return useMemo(() => {
    if (!db) return undefined
    return {
      db,
      actions,
      profiles: db.list('researchProfile'),
      sources: db.list('huntSource'),
      criteria: currentCriteria(db.meta),
      brief: briefOf(db.meta),
      user: db.settings.userName || '',
      day: today(),
    }
  }, [db, actions])
}
export type Mr = NonNullable<ReturnType<typeof useMr>>


/** Đổi chặng đơn đăng ký; Chốt chỉ qua "ghi nhận ký hợp đồng", Không chốt bắt buộc lý do. */
export function useChangeIntakeStage(mr: Mr | undefined, open: (id: string, sub?: string) => void) {
  const { ask, dialog } = useConfirm()
  const change = async (p: GrowthRecord, to: string) => {
    if (!mr || (p.intakeStatus || 'moi-dang-ky') === to) return
    if (to === 'da-chot') {
      toast.info('Chốt = ký hợp đồng tư vấn. Đã mở phiếu khách — vào mục “Đơn đăng ký và Zoom”, bấm ghi nhận ký hợp đồng để khách lên Bước 1.', { duration: 9000 })
      open(p.id, 'table')
      return
    }
    if (to === 'khong-chot') {
      const why = await ask<string>({ title: `${profileName(p)} không chốt?`, input: { label: 'Lý do không chốt (bắt buộc)', required: true }, confirmText: 'Không chốt', danger: true })
      if (!why?.trim()) return
      await mr.actions.patch('researchProfile', p.id, { intakeStatus: to, dropReason: why.trim() }, { summary: `Khách đăng ký → Không chốt: ${why.trim()}` })
      return
    }
    await mr.actions.patch('researchProfile', p.id, { intakeStatus: to }, { summary: `Khách đăng ký → ${MR_INTAKE_LABEL[to]}` })
  }
  return { change, dialog }
}
