import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { api } from '@/lib/api'
import type { HealthResponse } from '@/lib/api'
import { ThemeCard } from './theme-card'
import { ComposioCard } from './composio-card'

export function SettingsPage() {
  const [url, setUrl] = useState('http://127.0.0.1:8800')
  const [checking, setChecking] = useState(false)

  async function check() {
    setChecking(true)
    try {
      const h = await api<HealthResponse>('/health')
      if (h.genbot.reachable) toast.success(`GenBot đang chạy tại ${h.genbot.baseUrl}`)
      else toast.error(h.genbot.error ?? 'Chưa gọi được GenBot')
    } catch (e) {
      toast.error(e instanceof Error ? `Server Founder Agentic OS chưa trả lời: ${e.message}` : 'Server Founder Agentic OS chưa trả lời')
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="grid max-w-5xl gap-4 p-4 lg:px-6">
        <ThemeCard />
        <Card>
          <CardHeader>
            <CardTitle>Kết nối GenBot</CardTitle>
            <CardDescription>Địa chỉ Bot API của GenBot trên máy này.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Label htmlFor="genbot-url">Địa chỉ</Label>
            <div className="flex gap-2">
              <Input id="genbot-url" value={url} onChange={(e) => setUrl(e.target.value)} />
              <Button onClick={check} disabled={checking}>{checking ? 'Đang kiểm tra…' : 'Kiểm tra'}</Button>
            </div>
          </CardContent>
        </Card>
        <ComposioCard />
        <Card>
          <CardHeader>
            <CardTitle>Zalo</CardTitle>
            <CardDescription>Sẽ làm ở giai đoạn P2.</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-3">
            <Switch id="zalo-consent" disabled />
            <Label htmlFor="zalo-consent">Đồng ý điều khoản thư viện Zalo không chính thức (AGPL)</Label>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Dữ liệu</CardTitle>
            <CardDescription>Dữ liệu cũ ở old/data, sẽ chuyển ở P2.</CardDescription>
          </CardHeader>
        </Card>
      </div>
  )
}
