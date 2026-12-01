// Tạo hồ sơ Market Research trống (hoặc có sẵn dữ liệu) theo chế độ demo/thật hiện tại.
import { toast } from 'sonner'
import type { GrowthFields } from '@aios/shared'
import { today } from '../../lib/format'
import { useMr } from './mr-hooks'

export function useCreateProfile() {
  const mr = useMr()
  return async (data: GrowthFields = {}, summary = 'Tạo hồ sơ Market Research') => {
    if (!mr) return undefined
    const rec = await mr.actions.create(
      'researchProfile',
      { foundDate: today(), researcher: mr.user, owner: mr.user, criteriaVersion: mr.criteria.version, entrySource: 'tu-nghien-cuu', ...data },
      { summary },
    )
    toast.success('Đã tạo hồ sơ — điền thông tin, hệ thống tự lưu')
    return rec
  }
}
