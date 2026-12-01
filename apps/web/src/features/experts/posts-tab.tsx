import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clapperboard, ExternalLink } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { ExpertPost, ExpertPostsMode } from '@aios/shared'
import { errMsg, expertsApi, fmtDay, fmtNum, fmtRatio, fmtTime, PLATFORM_LABEL } from './experts-api'

const KIND_LABEL: Record<string, string> = { post: 'Bài', repost: 'Đăng lại', repo: 'Repo mới', release: 'Bản phát hành', star: 'Star' }

function PostCard({ p }: { p: ExpertPost }) {
  const qc = useQueryClient()
  const nav = useNavigate()
  const send = useMutation({
    mutationFn: () => expertsApi.toDream(p.id),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['experts', 'posts'] })
      toast.success('Đã gửi sang Dream 100 để phân tích.', r.videoId ? { action: { label: 'Mở', onClick: () => nav(`/dream?analysis=${encodeURIComponent(r.videoId!)}`) } } : undefined)
    },
    onError: (e) => toast.error(errMsg(e)),
  })
  const canVideo = p.kind === 'post' && p.platform !== 'github'
  const text = [p.title, p.text].filter(Boolean).join(' · ').replace(/\s+/g, ' ').slice(0, 280)
  return (
    <Card>
      <CardContent className="space-y-2 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{PLATFORM_LABEL[p.platform]}</Badge>
          <Badge variant="secondary">{KIND_LABEL[p.kind] ?? p.kind}</Badge>
          <span className="font-medium">{p.person}</span>
          <span className="text-xs text-muted-foreground">@{p.handle} · {fmtTime(p.postedAt)}</span>
          {p.ratio !== null ? <Badge>{fmtRatio(p.ratio)}</Badge> : null}
          {p.engagement !== null ? <span className="text-xs text-muted-foreground">{fmtNum(p.engagement)} {p.platform === 'github' ? 'sao' : 'tương tác'}</span> : null}
          {p.outlierDay ? <span className="text-xs text-muted-foreground">chọn ngày {fmtDay(p.outlierDay)}</span> : null}
        </div>
        <p className="line-clamp-3 whitespace-pre-line">{text || '(không có nội dung)'}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="link" size="sm" className="h-auto p-0" asChild>
            <a href={p.url} target="_blank" rel="noreferrer">Mở bài <ExternalLink /></a>
          </Button>
          {canVideo ? (
            <Button variant="outline" size="sm" className="ml-auto" onClick={() => send.mutate()} disabled={send.isPending}>
              <Clapperboard /> {p.sentToDream ? 'Phân tích lại bằng Dream 100' : 'Phân tích video bằng Dream 100'}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

export function PostsTab() {
  const [mode, setMode] = useState<ExpertPostsMode>('outliers')
  const posts = useQuery({ queryKey: ['experts', 'posts', mode], queryFn: () => expertsApi.posts(mode) })
  return (
    <div className="space-y-3">
      <Tabs value={mode} onValueChange={(m) => setMode(m as ExpertPostsMode)}>
        <TabsList>
          <TabsTrigger value="outliers">Vượt trội</TabsTrigger>
          <TabsTrigger value="recent">Mới nhất</TabsTrigger>
        </TabsList>
      </Tabs>
      {posts.isLoading ? <Skeleton className="h-32 w-full" /> : posts.data?.length ? (
        <div className="grid gap-3 lg:grid-cols-2">{posts.data.map((p) => <PostCard key={p.id} p={p} />)}</div>
      ) : (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {mode === 'outliers'
              ? 'Chưa có bài vượt trội. Cần ít nhất 5 bài cũ hơn 20 giờ của một tài khoản X hoặc Reddit để so, bài RSS Reddit không có điểm nên không chấm được.'
              : 'Chưa có bài nào. Thêm chuyên gia rồi bấm Quét ngay.'}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
