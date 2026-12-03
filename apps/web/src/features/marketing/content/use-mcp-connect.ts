import { toast } from 'sonner'
import { contentApi, useMcpMutation } from './content-api'

export function useMcpConnect() {
  const m = useMcpMutation(() => contentApi.mcpRegister())
  return {
    pending: m.isPending,
    connect: () => m.mutate(false, { onSuccess: (s) => (s.registered ? toast.success('Đã kết nối GenBot') : toast.warning(s.error ?? 'Chưa kết nối được')), onError: (e: Error) => toast.error(e.message) }),
  }
}
