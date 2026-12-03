// Gọi API của apps/server (Vite proxy /api → 127.0.0.1:4480 khi dev).
import { handleAuthResponse } from '@/lib/auth'

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    await handleAuthResponse(res) // 401 → sang đăng nhập GenBot, 403 admin_only → báo
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`)
  }
  return (await res.json()) as T
}

export interface HealthResponse {
  ok: boolean
  version: string
  genbot: { baseUrl: string; reachable: boolean; error?: string }
}
