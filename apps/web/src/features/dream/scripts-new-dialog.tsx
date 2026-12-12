import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { dreamI18n } from '@/i18n/dream'
import { cn } from '@/lib/utils'
import { studioApi, thumbSrc } from './dream-api'
import { useDreamNav } from './dream-nav'

export function NewScriptDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = dreamI18n.useT()
  const qc = useQueryClient()
  const nav = useDreamNav()
  const [mode, setMode] = useState('idea')
  const [ideaId, setIdeaId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const shortlist = useQuery({ queryKey: ['dream', 'scripts', 'ideas', 'shortlist'], queryFn: () => studioApi.ideas('shortlist'), enabled: open })
  const inbox = useQuery({ queryKey: ['dream', 'scripts', 'ideas', 'inbox'], queryFn: () => studioApi.ideas('inbox'), enabled: open })
  const ideas = [...(shortlist.data?.ideas ?? []), ...(inbox.data?.ideas ?? [])]

  const create = useMutation({
    mutationFn: () => (mode === 'idea' ? studioApi.createScript({ ideaId: ideaId ?? undefined }) : studioApi.createScript({ title: title.trim() || undefined, body })),
    onSuccess: async (s) => {
      await qc.invalidateQueries({ queryKey: ['dream', 'scripts'] })
      if (mode === 'paste') await studioApi.patchScript(s.id, { step: 'script' }).catch(() => undefined)
      onOpenChange(false)
      nav.openScript(s.id)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t('scripts.new.error')),
  })
  const ready = mode === 'idea' ? ideaId !== null : body.trim().length > 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('scripts.new.title')}</DialogTitle>
          <DialogDescription>{t('scripts.new.desc')}</DialogDescription>
        </DialogHeader>
        <Tabs value={mode} onValueChange={setMode}>
          <TabsList>
            <TabsTrigger value="idea">{t('scripts.new.tabIdea')}</TabsTrigger>
            <TabsTrigger value="paste">{t('scripts.new.tabPaste')}</TabsTrigger>
          </TabsList>
          <TabsContent value="idea" className="mt-3">
            <div className="max-h-[45vh] space-y-2 overflow-y-auto">
              {ideas.length === 0 && <p className="text-muted-foreground text-sm">{t('scripts.new.noIdeas')}</p>}
              {ideas.map((i) => (
                <button key={i.id} type="button" onClick={() => setIdeaId(i.id)} aria-pressed={ideaId === i.id}
                  className={cn('flex w-full gap-2 rounded-lg border p-2 text-left text-sm', ideaId === i.id ? 'border-primary bg-tint text-tint-foreground ring-primary/40 ring-2' : 'hover:bg-muted/50')}>
                  {i.video?.thumbnail && <img src={thumbSrc(i.video.thumbnail)} alt="" className="h-14 w-10 shrink-0 rounded object-cover" />}
                  <span className="min-w-0">
                    <span className="block font-medium">{i.title}</span>
                    <span className="text-muted-foreground line-clamp-2 text-xs">{i.status === 'shortlist' ? t('scripts.new.shortlistPrefix') : t('scripts.new.inboxPrefix')}{i.summary}</span>
                  </span>
                </button>
              ))}
            </div>
          </TabsContent>
          <TabsContent value="paste" className="mt-3 space-y-2">
            <Input placeholder={t('scripts.new.titlePlaceholder')} aria-label={t('scripts.new.titleAria')} value={title} onChange={(e) => setTitle(e.target.value)} />
            <Textarea rows={10} placeholder={t('scripts.new.bodyPlaceholder')} aria-label={t('scripts.new.bodyAria')} value={body} onChange={(e) => setBody(e.target.value)} />
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button disabled={!ready || create.isPending} onClick={() => create.mutate()}>{create.isPending ? t('scripts.new.creating') : t('scripts.new.createBtn')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
