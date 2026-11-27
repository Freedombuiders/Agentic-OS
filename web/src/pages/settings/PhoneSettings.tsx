// Cài đặt › Điện thoại (T23): switch the phone gateway on (after an explanation of what that opens) or off, and list,
// revoke paired phones. Off by default.
import { Smartphone } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { ConfirmModal } from '@/components/ConfirmModal';
import { Modal } from '@/components/Modal';
import { PageState } from '@/components/PageState';
import { Pill } from '@/components/Pill';
import { Toggle } from '@/components/Toggle';
import { Card } from '@/components/ui';
import { errorText } from '@/lib/api';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { SCOPE_LABEL, TUNNEL_LABEL, disableMobile, enableMobile, revokeDevice, type MobileStatus, type PairedDevice } from '@/lib/mobile';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';

const TUNNEL_TONE = { off: 'neutral', starting: 'warn', running: 'success', restarting: 'warn', missing: 'error', error: 'error' } as const;

/** What switching on opens. Shown every time before the feature is switched on. */
export function PhoneExplainer({ port }: { port: number }) {
  return (
    <div class="grid gap-2 text-[13px] leading-[1.55]">
      <p class="m-0">Bật lên thì điện thoại của bạn gọi được máy này từ bất cứ đâu. Cụ thể máy sẽ:</p>
      <ul class="m-0 grid gap-1.5 pl-5">
        <li>Mở một <b>cổng riêng cho điện thoại</b> ở <span class="mono">127.0.0.1:{port}</span>. Cổng này chỉ có các đường <span class="mono">/mobile/*</span>, không có giao diện web hay API chính của máy.</li>
        <li>Chạy <b>cloudflared</b> để mở một đường hầm từ Internet tới cổng đó. Địa chỉ đường hầm (<span class="mono">….trycloudflare.com</span>) đổi mỗi lần bật và được báo cho AgenticOS Cloud để điện thoại tìm thấy máy.</li>
        <li>Chỉ <b>điện thoại đã ghép</b> mới gọi được: đăng nhập cùng tài khoản cloud với máy, xin một vé ghép sống 5 phút, dùng một lần. Mỗi điện thoại có mã riêng, bạn thu hồi được bất cứ lúc nào ở đây.</li>
        <li>Lúc này điện thoại chỉ <b>xem</b> được danh sách Cần bạn. Duyệt và trả lời tin sẽ có sau, theo quyền của từng điện thoại.</li>
      </ul>
      <p class="m-0">Dữ liệu shop đi thẳng từ máy tới điện thoại. AgenticOS Cloud chỉ biết địa chỉ đường hầm, không thấy dữ liệu nào. Đường hầm đi qua máy chủ của Cloudflare: kết nối được mã hoá HTTPS tới Cloudflare, và như mọi dịch vụ chuyển tiếp, Cloudflare là bên vận chuyển dữ liệu đó.</p>
      <p class="hint m-0">Cần: máy đã đăng nhập AgenticOS Cloud, và đã cài cloudflared. Tắt là đóng đường hầm và cổng ngay; điện thoại đã ghép vẫn giữ, bật lại là dùng tiếp.</p>
    </div>
  );
}

function DeviceRow({ d, onRevoke }: { d: PairedDevice; onRevoke: () => void }) {
  const revoked = !!d.revokedAt;
  return (
    <tr class={revoked ? 'opacity-60' : ''}>
      <td class="font-medium">{d.label}</td>
      <td><div class="flex flex-wrap gap-1">{d.scopes.map((s) => <Pill key={s} tone="neutral">{SCOPE_LABEL[s]}</Pill>)}</div></td>
      <td class="hint">{formatDateTime(d.createdAt)}</td>
      <td class="hint">{d.lastSeenAt ? formatRelativeTime(d.lastSeenAt) : '—'}</td>
      <td class="text-right">
        {revoked ? <span class="hint">Đã thu hồi</span> : (
          <button type="button" class="control-button control-sm control-danger" onClick={onRevoke} aria-label={`Thu hồi ${d.label}`}>Thu hồi</button>
        )}
      </td>
    </tr>
  );
}

export function PhoneSettings() {
  const status = useFetch<MobileStatus>('/mobile/status', 5000);
  const devices = useFetch<{ items: PairedDevice[] }>('/mobile/devices', 15000);
  const [explain, setExplain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<PairedDevice | null>(null);
  const s = status.data;

  async function switchOn() {
    setBusy(true);
    try {
      await enableMobile();
      setExplain(false);
      pushToast({ tone: 'success', title: 'Đã bật kết nối điện thoại', description: 'Mở app trên điện thoại, vào Cài đặt › Ghép máy.' });
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa bật được', description: errorText(e) });
    } finally {
      setBusy(false);
      status.refresh();
    }
  }

  async function switchOff() {
    setBusy(true);
    try {
      await disableMobile();
      pushToast({ tone: 'success', title: 'Đã tắt kết nối điện thoại: đường hầm và cổng đã đóng' });
    } catch (e) {
      pushToast({ tone: 'error', title: 'Không tắt được', description: errorText(e) });
    } finally {
      setBusy(false);
      status.refresh();
    }
  }

  async function revoke(d: PairedDevice) {
    setRevoking(null);
    try {
      await revokeDevice(d.id);
      pushToast({ tone: 'success', title: `Đã thu hồi ${d.label}`, description: 'Điện thoại này không gọi được máy nữa.' });
    } catch (e) {
      pushToast({ tone: 'error', title: 'Không thu hồi được', description: errorText(e) });
    } finally {
      devices.refresh();
      status.refresh();
    }
  }

  const items = devices.data?.items ?? [];
  return (
    <Card title="Điện thoại" class="mb-3">
      <PageState loading={status.loading && !s} error={status.error} />
      {s && (
        <div class="grid gap-3">
          <div class="flex items-center gap-3">
            <Smartphone size={18} class={s.enabled ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-faint)]'} />
            <div class="min-w-0 flex-1">
              <div class="text-[12.5px] font-medium" data-testid="phone-state">
                {s.enabled ? 'Đang bật: điện thoại đã ghép gọi được máy này' : 'Đang tắt: điện thoại không gọi được máy này'}
              </div>
              <div class="hint">Cho app AgenticOS trên điện thoại xem việc cần bạn ở máy này qua một đường hầm riêng. Mặc định tắt.</div>
            </div>
            <Toggle on={s.enabled} disabled={busy} onChange={() => (s.enabled ? void switchOff() : setExplain(true))} ariaLabel="Kết nối điện thoại" />
          </div>

          {s.enabled && (
            <div class="grid gap-1 text-[12px]">
              <div class="flex flex-wrap items-center gap-2">
                <span>Đường hầm</span>
                <Pill tone={TUNNEL_TONE[s.tunnel.state]}>{TUNNEL_LABEL[s.tunnel.state]}</Pill>
                {s.tunnel.url && <span class="mono truncate" title={s.tunnel.url}>{new URL(s.tunnel.url).host}</span>}
              </div>
              {s.tunnel.error && <div class={s.tunnel.state === 'missing' || s.tunnel.state === 'error' ? 'text-[var(--color-status-failed)]' : 'hint'}>{s.tunnel.error}</div>}
              <div class="hint">
                Cổng {s.gateway.listening ? <>mở ở <span class="mono">{s.gateway.host}:{s.gateway.port}</span></> : 'đang đóng'}
                {s.cloud.machineLabel && <> · Tên máy trên cloud: <b>{s.cloud.machineLabel}</b></>}
                {s.cloud.account && <> · Tài khoản {s.cloud.account}</>}
              </div>
              {s.cloud.lastReport && !s.cloud.lastReport.ok && <div class="text-[var(--color-status-review)]">Chưa báo được địa chỉ cho cloud: {s.cloud.lastReport.error}</div>}
            </div>
          )}
          {!s.enabled && !s.cloud.signedIn && <div class="hint">Cần đăng nhập AgenticOS Cloud trước (trang Kết nối hoặc Kho dữ liệu).</div>}

          <div>
            <div class="mb-1 text-[12.5px] font-medium">Điện thoại đã ghép</div>
            {items.length === 0 ? (
              <div class="hint">Chưa có điện thoại nào. Bật kết nối, rồi trên app điện thoại vào Cài đặt › Ghép máy.</div>
            ) : (
              <div class="overflow-x-auto">
                <table class="table">
                  <thead><tr><th>Điện thoại</th><th>Quyền</th><th>Ghép lúc</th><th>Dùng lần cuối</th><th /></tr></thead>
                  <tbody>{items.map((d) => <DeviceRow key={d.id} d={d} onRevoke={() => setRevoking(d)} />)}</tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <Modal
        open={explain}
        onClose={() => setExplain(false)}
        title="Bật kết nối điện thoại?"
        width={560}
        closeDisabled={busy}
        footer={
          <>
            <button type="button" class="control-button" disabled={busy} onClick={() => setExplain(false)}>Huỷ</button>
            <button type="button" class="control-button control-accent" disabled={busy} onClick={() => void switchOn()}>{busy ? 'Đang bật…' : 'Tôi hiểu, bật lên'}</button>
          </>
        }
      >
        <PhoneExplainer port={s?.gateway.port ?? 4382} />
      </Modal>
      <ConfirmModal
        open={!!revoking}
        onClose={() => setRevoking(null)}
        onConfirm={() => revoking && void revoke(revoking)}
        destructive
        title={`Thu hồi ${revoking?.label ?? ''}?`}
        body="Điện thoại này bị ngắt ngay ở lần gọi tới. Muốn dùng lại thì ghép lại từ app."
        confirmLabel="Thu hồi"
      />
    </Card>
  );
}
