import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { useLocation } from 'wouter-preact';
import { Settings2 } from 'lucide-preact';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiPut, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { useFetch, type FetchState } from '@/lib/useFetch';
import type { Overview, ScanDto } from './lib';
import { ScanPanel } from './ScanPanel';

export function useOverview(): FetchState<Overview> {
  return useFetch<Overview>('/api/m/dream/overview');
}
export type DreamSection = 'channels' | 'videos' | 'formulas' | 'ideas';
const SECTIONS: [DreamSection, string, string, string][] = [
  ['channels', '/m/dream', 'Kênh theo dõi', 'Chọn những kênh bạn muốn học và theo dõi video vượt trội của từng kênh.'],
  ['videos', '/m/dream/videos', 'Video nổi bật', 'Tìm video vượt trung vị của chính kênh đó, phân tích cấu trúc và chuyển thể thành nội dung của bạn.'],
  ['formulas', '/m/dream/formulas', 'Công thức', 'Rút cấu trúc từ video tham khảo và kiểm chứng hiệu quả trên kênh của bạn.'],
  ['ideas', '/m/dream/ideas', 'Đề xuất hôm nay', 'Chọn ý tưởng từ công thức đã học. Bạn duyệt nội dung trước khi đăng.'],
];

export function DreamHeader({ active, overview, aside, actions, onScanChange }: { active: DreamSection; overview: FetchState<Overview>; aside?: string; actions?: ComponentChildren; onScanChange?: () => void }) {
  const [, navigate] = useLocation();
  const [config, setConfig] = useState(false);
  const scan = useFetch<ScanDto>('/api/m/dream/scan');
  const section = SECTIONS.find(([key]) => key === active)!;
  const o = overview.data;
  const blocked = o && (o.folderError || !o.agent || !o.agents.some((a) => a.id === o.agent?.id) || o.tools.some((t) => !t.path));
  return (
    <header className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Dream 100</p>
          <h1 className="m-0 text-[28px] font-semibold tracking-tight">{section[2]}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{section[3]}</p>
          {aside && <p className="mt-2 break-words text-xs text-muted-foreground">{aside}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Sheet open={config} onOpenChange={setConfig}>
            <SheetTrigger asChild><Button variant="outline"><Settings2 size={16} />Cấu hình</Button></SheetTrigger>
            <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
              <SheetHeader><SheetTitle>Cấu hình Dream 100</SheetTitle><SheetDescription>Thư mục, agent phân tích, lịch quét và giới hạn chi phí. Thay đổi được lưu khi bạn chọn hoặc rời ô nhập.</SheetDescription></SheetHeader>
              <div className="flex min-w-0 flex-col gap-6 p-6">
                {overview.error && <Alert variant="destructive"><AlertDescription>{overview.error}</AlertDescription></Alert>}
                <SetupBar overview={overview} />
                {scan.error && <Alert variant="destructive"><AlertDescription>{scan.error}</AlertDescription></Alert>}
                <ScanPanel scan={scan} onChange={() => { overview.refresh(); onScanChange?.(); }} />
              </div>
            </SheetContent>
          </Sheet>
          {actions}
        </div>
      </div>
      <nav aria-label="Các phần của Dream 100" className="min-w-0 max-w-full overflow-x-auto">
        <Tabs value={active} onValueChange={(value) => navigate(SECTIONS.find(([key]) => key === value)![1])}>
          <TabsList className="w-max justify-start">
            {SECTIONS.map(([key, , label]) => <TabsTrigger key={key} value={key}>{label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
      </nav>
      {overview.error && <Alert variant="destructive"><AlertDescription className="flex flex-wrap items-center justify-between gap-2">Không tải được cấu hình. <Button size="sm" variant="outline" onClick={overview.refresh}>Thử lại</Button></AlertDescription></Alert>}
      {blocked && <Alert><AlertDescription className="flex flex-wrap items-center justify-between gap-2"><span>{o.folderError || (!o.agent || !o.agents.some((a) => a.id === o.agent?.id) ? 'Chưa có agent phân tích sẵn sàng.' : 'Thiếu công cụ để phân tích video.')}</span><Button size="sm" variant="outline" onClick={() => setConfig(true)}>Kiểm tra cấu hình</Button></AlertDescription></Alert>}
    </header>
  );
}

function SetupBar({ overview }: { overview: FetchState<Overview> }) {
  const folders = useFetch<{ items: { id: string; name: string }[] }>('/api/brain/folders');
  const [saving, setSaving] = useState(false);
  const o = overview.data;
  if (!o) return null;
  async function save(patch: { brainFolder?: string; analystAgent?: string }) {
    setSaving(true);
    try { await apiPut('/api/m/dream/settings', patch); overview.refresh(); }
    catch (e) { pushToast({ tone: 'error', title: 'Chưa lưu được', description: errorText(e) }); }
    finally { setSaving(false); }
  }
  const missing = o.tools.filter((t) => !t.path);
  const installs = [...new Set(missing.map((t) => t.fix).filter(Boolean))] as string[];
  return (
    <section className="flex min-w-0 flex-col gap-4" aria-label="Lưu trữ và phân tích">
      <h2 className="text-base font-semibold">Lưu trữ và phân tích</h2>
      <Label className="grid gap-2">Ghi chú vào thư mục
        <NativeSelect value={o.folder ?? ''} disabled={saving} onChange={(e) => void save({ brainFolder: (e.target as HTMLSelectElement).value })}>
          <option value="">Chọn thư mục Second Brain…</option>
          {(folders.data?.items ?? []).map((f) => <option key={f.id} value={f.id}>{f.name || f.id}</option>)}
        </NativeSelect>
      </Label>
      {o.folder && <code className="break-all text-xs text-muted-foreground">{o.folder}/dream-100/</code>}
      {folders.error && <p role="alert" className="text-sm text-destructive">{folders.error}</p>}
      <Label className="grid gap-2">Agent gắn nhãn
        <NativeSelect value={o.agent?.id ?? ''} disabled={saving} onChange={(e) => void save({ analystAgent: (e.target as HTMLSelectElement).value })}>
          {!o.agent && <option value="">Chọn agent…</option>}
          {o.agent && !o.agents.some((a) => a.id === o.agent!.id) && <option value={o.agent.id}>{o.agent.name} (chưa dùng được)</option>}
          {o.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </NativeSelect>
      </Label>
      {o.folderError && <p className="text-sm text-destructive">{o.folderError}</p>}
      {o.agent && !o.agent.images && <p className="text-sm text-muted-foreground">Agent này chỉ phân tích bằng phụ đề. Video không có phụ đề sẽ ghi “thiếu dữ liệu”.</p>}
      {missing.length > 0 && <Alert><AlertDescription>Máy chưa có {missing.map((t) => t.tool).join(', ')}. Mở Terminal và chạy {installs.map((c, i) => <span key={c}>{i > 0 && ' và '}<code className="break-all">{c}</code></span>)}.</AlertDescription></Alert>}
    </section>
  );
}
