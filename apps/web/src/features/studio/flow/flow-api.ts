// Tab Flow Studio: gọi các hàm của flow-mcp qua /api/flow/call/<hàm> (server AIOS chuyển tiếp kèm mã truy cập).
import { useQuery } from '@tanstack/react-query'
import type { FlowVoicePreset, FlowMethod, FlowOutputs, FlowSession, FlowStatus } from '@aios/shared'
import { api } from '@/lib/api'

export const flowApi = {
  status: () => api<FlowStatus>('/flow/status'),
  restart: () => api<FlowStatus>('/flow/restart', { method: 'POST' }),
  link: () => api<FlowStatus>('/flow/link', { method: 'POST' }),
  /** Gọi một hàm của flow-mcp. Tham số đúng như zod shape trong vendor/flow-mcp/src/core.ts (snake_case). */
  call: <T = unknown>(method: FlowMethod, args: Record<string, unknown> = {}) =>
    api<T>(`/flow/call/${method}`, { method: 'POST', body: JSON.stringify(args) }),
}

/** Địa chỉ xem/tải một file flow-mcp đã lưu (ảnh, video, âm thanh; hỗ trợ tua). */
export const mediaUrl = (path: string) => `/api/flow/media?path=${encodeURIComponent(path)}`

export const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path
export const isVideo = (path: string) => /\.(mp4|webm|mov)$/i.test(path)
export const isAudio = (path: string) => /\.(m4a|mp3|wav|aiff?)$/i.test(path)

/** Tải một file lên cho flow-mcp dùng; trả đường dẫn tuyệt đối trên máy để đưa vào tham số (first_frame, clips…). */
export async function uploadFlowFile(file: File, onProgress?: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('POST', `/api/flow/upload?name=${encodeURIComponent(file.name)}`)
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)) }
    x.onload = () => {
      let body: { path?: string; error?: string } | null = null
      try { body = JSON.parse(x.responseText) } catch { /* bỏ qua */ }
      if (x.status >= 200 && x.status < 300 && body?.path) resolve(body.path)
      else reject(new Error(body?.error ?? `Tải lên lỗi (HTTP ${x.status})`))
    }
    x.onerror = () => reject(new Error('Không tải lên được, kiểm tra kết nối.'))
    x.send(file)
  })
}

/** Lời lỗi hay gặp của flow-mcp (tiếng Anh) → tiếng Việt; lỗi khác giữ nguyên. */
const KNOWN: [RegExp, string][] = [
  [/^A generation is running in the Flow tab/, 'Flow đang tạo một việc khác. Đợi việc đó xong (xem cột Kết quả) rồi thử lại.'],
  [/^Not signed in/, 'Chưa đăng nhập Google trong cửa sổ Flow. Vào tab Kết nối để kiểm tra.'],
  [/^Signed in, but no project is open/, 'Chưa mở dự án Flow. Vào tab Kết nối › Dự án mới, hoặc mở một dự án trong cửa sổ Flow.'],
]
export const errText = (e: unknown) => {
  const m = e instanceof Error ? e.message : 'Có lỗi xảy ra.'
  return KNOWN.find(([re]) => re.test(m))?.[1] ?? m
}

export const FLOW_KEYS = {
  status: ['flow', 'status'] as const,
  session: ['flow', 'session'] as const,
  jobs: ['flow', 'jobs'] as const,
  outputs: ['flow', 'outputs'] as const,
  characters: ['flow', 'characters'] as const,
  assets: (kind?: string) => ['flow', 'assets', kind ?? 'all'] as const,
  voices: ['flow', 'voices'] as const,
  techniques: ['flow', 'techniques'] as const,
}

export const useFlowStatus = () => useQuery({ queryKey: FLOW_KEYS.status, queryFn: flowApi.status, refetchInterval: 30_000 })

/** Phiên Flow (đăng nhập, dự án, credit). detailed mở bảng tài khoản Flow để đọc credit, nên chỉ gọi khi người dùng bấm. */
export const useFlowSession = (enabled: boolean) =>
  useQuery({
    queryKey: FLOW_KEYS.session,
    queryFn: () => flowApi.call<{ flow: FlowSession }>('status', { detailed: true }).then((r) => r.flow),
    enabled, staleTime: 60_000, retry: false,
  })

export const useFlowOutputs = (enabled = true) =>
  useQuery({ queryKey: FLOW_KEYS.outputs, queryFn: () => flowApi.call<FlowOutputs>('outputs'), enabled, refetchInterval: 20_000, retry: false })

/** Giọng custom (giọng gốc + cách nói), lưu ở server AIOS để bot cũng đọc được. */
export const voicePresetsApi = {
  list: () => api<{ presets: FlowVoicePreset[] }>('/flow/voices').then((r) => r.presets),
  save: (presets: FlowVoicePreset[]) => api<{ presets: FlowVoicePreset[] }>('/flow/voices', { method: 'PUT', body: JSON.stringify({ presets }) }).then((r) => r.presets),
  reset: () => api<{ presets: FlowVoicePreset[] }>('/flow/voices/reset', { method: 'POST' }).then((r) => r.presets),
}
export const useVoicePresets = () => useQuery({ queryKey: ['flow', 'voice-presets'], queryFn: voicePresetsApi.list })
