import { toast } from 'sonner'
import { marketingI18n } from '@/i18n/marketing'
import { contentApi, useMcpMutation } from './content-api'

export function useMcpConnect() {
  const m = useMcpMutation(() => contentApi.mcpRegister())
  return {
    pending: m.isPending,
    connect: () => m.mutate(false, { onSuccess: (s) => (s.registered ? toast.success(marketingI18n.t('mcp.connectedToast')) : toast.warning(s.error ?? marketingI18n.t('mcp.connectFailed'))), onError: (e: Error) => toast.error(e.message) }),
  }
}
