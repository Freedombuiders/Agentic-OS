import { OctagonAlert } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { PageHeader } from '@/components/PageHeader';
import { PageState } from '@/components/PageState';
import { ConfirmModal } from '@/components/ConfirmModal';
import { Toggle } from '@/components/Toggle';
import { Card } from '@/components/ui';
import { apiPut, errorText, getToken, setToken } from '@/lib/api';
import type { SettingsDto } from '@/lib/api-types';
import { getAppearance, setAppearance } from '@/lib/personalization';
import type { Appearance } from '@/lib/personalization';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';
import { PhoneSettings } from './settings/PhoneSettings';
import { SetupSettings } from './settings/SetupSettings';

export default function SettingsPage() {
  const settings = useFetch<SettingsDto>('/settings');
  const [confirmStop, setConfirmStop] = useState(false);
  const [appearance, setAppearanceState] = useState<Appearance>(getAppearance());
  const [token, setTokenInput] = useState(getToken());

  async function setStop(on: boolean) {
    setConfirmStop(false);
    try {
      await apiPut('/settings', { emergencyStop: on });
      settings.refresh();
      pushToast({ tone: on ? 'warn' : 'success', title: on ? 'Đã dừng khẩn cấp: không nhận việc mới' : 'Đã bật lại: nhận việc bình thường' });
    } catch (e) {
      pushToast({ tone: 'error', title: 'Không đổi được', description: errorText(e) });
    }
  }

  const s = settings.data;
  return (
    <div class="page">
      <PageHeader title="Cài đặt" />

      <Card title="Dừng khẩn cấp" class="mb-3">
        <PageState loading={settings.loading && !s} error={settings.error} />
        {s && (
          <div class="flex items-center gap-3">
            <OctagonAlert size={18} class={s.emergencyStop ? 'text-[var(--color-status-failed)]' : 'text-[var(--color-text-faint)]'} />
            <div class="min-w-0 flex-1">
              <div class="text-[12.5px] font-medium">{s.emergencyStop ? 'Đang dừng: hệ thống không nhận việc mới' : 'Đang hoạt động bình thường'}</div>
              <div class="hint">Bật để ngừng giao việc mới cho mọi agent. Việc đang chạy vẫn tiếp tục cho đến khi xong hoặc bạn huỷ.</div>
            </div>
            <Toggle on={s.emergencyStop} onChange={() => (s.emergencyStop ? void setStop(false) : setConfirmStop(true))} ariaLabel="Dừng khẩn cấp" />
          </div>
        )}
      </Card>

      <SetupSettings />

      <PhoneSettings />

      <div class="grid gap-3 md:grid-cols-2">
        <Card title="Giao diện">
          <div class="flex gap-1.5">
            {(['dark', 'light', 'system'] as Appearance[]).map((m) => (
              <button key={m} type="button" class={`toolbar-control ${appearance === m ? 'is-active' : ''}`} onClick={() => { setAppearance(m); setAppearanceState(m); }}>{m === 'dark' ? 'Tối' : m === 'light' ? 'Sáng' : 'Theo hệ thống'}</button>
            ))}
          </div>
        </Card>
        <Card title="Mã truy cập">
          <div class="flex items-center gap-2">
            <input class="field" type="password" autocomplete="off" placeholder="Trống nếu không đặt AIOS_TOKEN" value={token} onInput={(e) => setTokenInput((e.target as HTMLInputElement).value)} />
            <button type="button" class="control-button" onClick={() => { setToken(token.trim()); pushToast({ tone: 'success', title: 'Đã lưu mã truy cập trên trình duyệt này' }); location.reload(); }}>Lưu</button>
          </div>
          <div class="hint mt-1.5">Chỉ cần khi máy chủ đặt AIOS_TOKEN. Mã được lưu trong trình duyệt này.</div>
        </Card>
        {s && <Card title="Hệ thống"><div class="text-[12px] leading-6">Phiên bản <span class="mono">{s.version}</span><br />Múi giờ <span class="mono">{s.timezone}</span><br />Chạy song song tối đa <b>{s.maxParallel}</b> việc</div></Card>}
      </div>

      <ConfirmModal open={confirmStop} onClose={() => setConfirmStop(false)} onConfirm={() => void setStop(true)} destructive title="Dừng khẩn cấp?" body="Hệ thống sẽ ngừng nhận việc mới cho mọi agent. Việc đang chạy không bị ngắt." confirmLabel="Dừng nhận việc" />
    </div>
  );
}
