import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Palette, Plug, Server } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api } from '@/lib/api'
import type { HealthResponse } from '@/lib/api'
import { ComposioCard } from './composio-card'
import { ThemeCard } from './theme-card'

const TABS = ['integrations', 'system', 'appearance'] as const
type SettingsTab = (typeof TABS)[number]

export function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: SettingsTab = (TABS as readonly string[]).includes(raw ?? '') ? (raw as SettingsTab) : 'integrations'
  const changeTab = (next: string) => setParams(next === 'integrations' ? {} : { tab: next })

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
    <Tabs value={tab} onValueChange={changeTab} className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-4 lg:px-6">
      <TabsList aria-label="Danh mục cài đặt" className="h-9 max-w-full shrink-0 self-start overflow-x-auto">
        <TabsTrigger value="integrations" className="px-3">
          <Plug aria-hidden />
          Kết nối kênh
        </TabsTrigger>
        <TabsTrigger value="system" className="px-3">
          <Server aria-hidden />
          GenBot & Dữ liệu
        </TabsTrigger>
        <TabsTrigger value="appearance" className="px-3">
          <Palette aria-hidden />
          Giao diện
        </TabsTrigger>
      </TabsList>

      <TabsContent value="integrations" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        <div className="grid max-w-3xl gap-4">
          <Card>
            <CardHeader><CardTitle>Thương hiệu, kênh & nhân vật</CardTitle><CardDescription>Thiết lập nguồn Marketing trong Brain để dùng khi viết nội dung và tạo video.</CardDescription></CardHeader>
            <CardContent><Button variant="outline" asChild><Link to="/marketing/setup">Mở thiết lập Marketing</Link></Button></CardContent>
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
        </div>
      </TabsContent>

      <TabsContent value="system" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        <div className="grid max-w-3xl gap-4">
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
          <Card>
            <CardHeader>
              <CardTitle>Dữ liệu</CardTitle>
              <CardDescription>Dữ liệu cũ ở old/data, sẽ chuyển ở P2.</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </TabsContent>

      <TabsContent value="appearance" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
        <div className="max-w-5xl">
          <ThemeCard />
        </div>
      </TabsContent>
    </Tabs>
  )
}
