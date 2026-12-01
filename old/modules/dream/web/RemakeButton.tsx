import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
// "Giao bot làm video": pick a GenBot bot (and an optional note) and hand it the model video. The bot gets a task;
// the owner approves its script and storyboard before anything is generated or posted.
import { useEffect, useState } from 'preact/hooks';
import { apiPost, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import type { Overview } from './lib';


export function RemakeButton({ target, agents, defaultAgent }: {
  target: { videoId: string } | { outlierId: string };
  agents: Overview['agents'];
  defaultAgent: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [agentId, setAgentId] = useState(defaultAgent ?? agents[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [given, setGiven] = useState<{ taskId: number; name: string } | null>(null);
  useEffect(() => {
    setAgentId((current) => agents.some((a) => a.id === current) ? current : agents.some((a) => a.id === defaultAgent) ? defaultAgent! : agents[0]?.id ?? '');
  }, [agents, defaultAgent]);

  if (given) {
    return (
      <span className="text-xs text-muted-foreground">
        Đã giao {given.name} · <a href={`/tasks/${given.taskId}`}>xem việc #{given.taskId}</a>
      </span>
    );
  }

  async function give() {
    setBusy(true);
    try {
      const r = await apiPost<{ taskId: number; agent: { id: string; name: string } }>('/api/m/dream/remake', { ...target, agentId, note });
      setGiven({ taskId: r.taskId, name: r.agent.name });
      setOpen(false);
      pushToast({ tone: 'success', title: `Đã giao ${r.agent.name} làm video`, description: 'Bot sẽ gửi kịch bản và bảng phân cảnh để bạn duyệt trước khi tạo video.' });
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa giao được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline">Giao bot làm video</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Giao bot làm video</DialogTitle><DialogDescription>Bot sẽ gửi kịch bản và bảng phân cảnh để bạn duyệt. Không đăng bài hoặc tạo video trả phí khi chưa được duyệt.</DialogDescription></DialogHeader>
        {!agents.length ? <Alert><AlertDescription>Chưa có bot GenBot nào chạy được. <a href="/bots" className="underline">Thêm khoá Bot API ở trang Agents.</a></AlertDescription></Alert> : <>
          <Label className="grid gap-2">Bot nhận việc
            <NativeSelect value={agentId} onChange={(e) => setAgentId((e.target as HTMLSelectElement).value)}>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </NativeSelect>
          </Label>
          <Label className="grid gap-2">Lời dặn (không bắt buộc)
            <Input value={note} maxLength={1000} placeholder="Ví dụ: bản cho chủ shop, 45 giây" onInput={(e) => setNote((e.target as HTMLInputElement).value)} />
          </Label>
        </>}
        <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Huỷ</Button><Button disabled={busy || !agents.some((a) => a.id === agentId)} onClick={() => void give()}>{busy ? 'Đang giao…' : 'Giao việc'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
