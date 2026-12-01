// On-demand AI composer. Sending retains the existing conversation/auth flow.
import { ArrowRight, Paperclip, Sparkles, X } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Link, useLocation } from 'wouter-preact';
import { apiPost, errorText } from '@/lib/api';
import { useAgents } from '@/lib/agents';
import { NO_BOT_HINT, usableBots } from '@/lib/bots';
import { createConversation } from '@/lib/chat-conversations';
import { COMMAND_AGENT_KEY, composeMessage, pickAgent, readAttachment } from '@/lib/command-bar';
import type { Attachment } from '@/lib/command-bar';
import { pushToast } from '@/lib/toasts';
import { bestMatch, BOTTOM_NAV, CORE_NAV } from '@/lib/nav';
import { navItems } from '@/module-host/host';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

function remembered(): string | null {
  try {
    return localStorage.getItem(COMMAND_AGENT_KEY);
  } catch {
    return null;
  }
}

export function CommandBar() {
  const [location, nav] = useLocation();
  const [open, setOpen] = useState(false);
  const { agents, loading } = useAgents();
  const [choice, setChoice] = useState<string | null>(remembered);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [sending, setSending] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  // only GenBot bots that have a key are offered (Open AgenticOS runs every agent on GenBot)
  const bots = usableBots(agents);
  const enabled = bots.filter((a) => a.enabled);
  const agentId = pickAgent(bots, choice);
  const canSend = !sending && agentId !== '' && (text.trim() !== '' || files.length > 0);
  // no bot has a key yet: point at the how-to on Đội AI · Bot instead of failing on send
  const noBot = !loading && enabled.length === 0;
  const current = bestMatch(location, [...CORE_NAV, ...navItems.value, ...BOTTOM_NAV]);
  useEffect(() => { setOpen(false); }, [location]);

  function pick(id: string) {
    setChoice(id);
    try {
      localStorage.setItem(COMMAND_AGENT_KEY, id);
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
  }

  async function attach(list: FileList | null) {
    for (const f of Array.from(list ?? [])) {
      try {
        const a = await readAttachment(f);
        setFiles((cur) => (cur.some((x) => x.name === a.name) ? cur : [...cur, a]));
      } catch (e) {
        pushToast({ tone: 'error', title: 'Không đính kèm được', description: errorText(e) });
      }
    }
    if (picker.current) picker.current.value = '';
  }

  async function submit(e: Event) {
    e.preventDefault();
    const content = composeMessage(text, files);
    if (!content || !canSend) return;
    setSending(true);
    try {
      const c = await createConversation(agentId);
      await apiPost(`/conversations/${encodeURIComponent(c.id)}/messages`, { content });
      setText('');
      setFiles([]);
      setOpen(false);
      nav(`/chat/${c.id}`);
    } catch (err) {
      pushToast({ tone: 'error', title: 'Chưa gửi được', description: errorText(err) });
    } finally {
      setSending(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild><Button className="shell-ai-launcher" aria-label="Mở trợ lý AI"><Sparkles size={16} aria-hidden="true" /><span>Trợ lý AI</span></Button></SheetTrigger>
      <SheetContent side="right" className="shell-ai-sheet">
      <SheetHeader>
        <SheetTitle>Trợ lý AI</SheetTitle>
        <SheetDescription>Giao việc cho đội AI và tiếp tục trong một cuộc trò chuyện mới.</SheetDescription>
      </SheetHeader>
      <form class="cmdbar" aria-label="Ra lệnh cho đội AI" onSubmit={(e) => void submit(e)}>
      <p class="cmdbar-context">Bạn đang xem: <strong>{current?.label ?? 'Không gian làm việc'}</strong></p>
      <div class="cmdbar-bot">
        <Label htmlFor="shell-command-agent">Chọn bot</Label>
        <NativeSelect id="shell-command-agent" value={agentId} disabled={enabled.length === 0 || sending} onChange={(e) => pick((e.target as HTMLSelectElement).value)} aria-label="Chọn bot">
          {enabled.length === 0 && <NativeSelectOption value="">{loading ? 'Đang tải…' : 'Chưa kết nối bot'}</NativeSelectOption>}
          {enabled.map((a) => <NativeSelectOption key={a.id} value={a.id}>{a.name}</NativeSelectOption>)}
        </NativeSelect>
      </div>
      {noBot && <div class="cmdbar-connect" role="status"><p>{NO_BOT_HINT}</p><Button asChild variant="outline"><Link href="/bots" data-testid="cmdbar-no-bot" title={NO_BOT_HINT}>Kết nối bot</Link></Button></div>}
      <div class="cmdbar-field">
        <Label htmlFor="shell-command-message">Bạn muốn đội AI làm gì</Label>
        <Textarea
          id="shell-command-message"
          className="cmdbar-input"
          aria-label="Bạn muốn đội AI làm gì"
          placeholder={noBot ? 'Kết nối bot ở Đội AI · Bot để bắt đầu' : 'Mô tả việc cần làm, kết quả bạn muốn nhận…'}
          value={text}
          disabled={sending}
          onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
        />
      </div>
      <p class="cmdbar-hint">Tệp chữ được gửi cùng nội dung yêu cầu. Enter xuống dòng; bấm Gửi để bắt đầu.</p>
      <input ref={picker} type="file" multiple accept=".txt,.md,.markdown,.csv,.tsv,.json,.yaml,.yml,.log,text/*" class="hidden" onChange={(e) => void attach((e.target as HTMLInputElement).files)} />
        {files.length > 0 && (
          <ul class="cmdbar-files" aria-label="Tệp đính kèm">
            {files.map((f) => (
              <li key={f.name}>
                <span class="truncate">{f.name}</span>
                <Button type="button" variant="ghost" size="icon" disabled={sending} aria-label={`Bỏ ${f.name}`} onClick={() => setFiles((cur) => cur.filter((x) => x.name !== f.name))}><X size={14} /></Button>
              </li>
            ))}
          </ul>
        )}
      <div class="cmdbar-actions">
        <Button type="button" variant="outline" disabled={sending} title="Đính kèm tệp chữ (.txt, .md, .csv, .json)" aria-label="Đính kèm tệp" onClick={() => picker.current?.click()}><Paperclip size={16} />Đính kèm</Button>
        <Button type="submit" aria-label="Gửi" disabled={!canSend}>{sending ? 'Đang gửi…' : 'Gửi'}<ArrowRight size={16} /></Button>
      </div>
      </form>
      </SheetContent>
    </Sheet>
  );
}
