// Embedded GenBot UI inside Đội AI · Bot (/bots): framed via the local loopback frame proxy
// (src/api/genbot-frame-proxy.ts) or AIOS_GENBOT_FRAME_URL, with status indicator and quick actions.
import { AppWindow, ExternalLink, Maximize2, Minimize2, RefreshCw } from 'lucide-preact';
import { createPortal } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { errorText } from '@/lib/api';
import { genbotApi, type GenbotFrameInfo } from '@/lib/genbot';
import { pushToast } from '@/lib/toasts';
import '@/styles/genbot-workspace.css';

export interface GenbotWorkspaceProps {
  /** Page header slot for the compact status/action bar; undefined renders it inside the workspace card. */
  toolbarSlot?: HTMLElement | null;
}

export function GenbotWorkspace({ toolbarSlot }: GenbotWorkspaceProps = {}) {
  const [info, setInfo] = useState<GenbotFrameInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [forceLoad, setForceLoad] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const workspaceRef = useRef<HTMLElement>(null);

  const probe = async (silent = false) => {
    if (!silent) setChecking(true);
    setError(null);
    try {
      const next = await genbotApi.frame();
      setInfo(next);
      if (next.running) {
        setForceLoad(false);
        setLaunching(false);
      }
    } catch (e) {
      if (!silent) setError(errorText(e));
    } finally {
      if (!silent) setChecking(false);
    }
  };

  useEffect(() => {
    void probe();
  }, []);

  const showFrame = !!info && (info.running || forceLoad);

  // While GenBot is offline (e.g. just clicked "Mở app GenBot"), poll every 2s so the iframe mounts automatically.
  useEffect(() => {
    if (showFrame || checking) return;
    const timer = setInterval(() => {
      void probe(true);
    }, 2000);
    return () => clearInterval(timer);
  }, [showFrame, checking]);

  useEffect(() => {
    const sync = () => setFullScreen(document.fullscreenElement === workspaceRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggleFullScreen = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await workspaceRef.current?.requestFullscreen?.();
  };

  const reload = () => {
    setLoaded(false);
    setRevision((v) => v + 1);
    void probe();
  };

  const openDesktopApp = async () => {
    setLaunching(true);
    try {
      await genbotApi.openApp();
      pushToast({ tone: 'success', title: 'Đang mở app GenBot…', description: 'Khung nhúng sẽ tự tải ngay khi GenBot sẵn sàng.' });
      void probe(true);
    } catch (e) {
      setLaunching(false);
      pushToast({ tone: 'error', title: 'Không mở được app GenBot', description: errorText(e) });
    }
  };

  const state: 'ready' | 'waiting' | 'offline' = showFrame
    ? loaded ? 'ready' : 'waiting'
    : checking || launching ? 'waiting' : 'offline';

  const statusText =
    state === 'ready' ? 'Đã mở GenBot' : state === 'waiting' ? 'Đang mở…' : 'Chưa chạy';

  const openHref = info?.directUrl || info?.url || 'http://127.0.0.1:8799';

  const toolbar = (
    <div class="genbot-bar" role="toolbar" aria-label="Điều khiển GenBot">
      <span class="genbot-state" role="status" data-state={state} title={statusText}>
        <i aria-hidden="true" />
        {state === 'ready' ? <span class="sr-only">{statusText}</span> : <span>{statusText}</span>}
      </span>
      <span class="genbot-sep" aria-hidden="true" />
      <button
        type="button"
        class="genbot-icon"
        title={fullScreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
        aria-label={fullScreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
        onClick={() => void toggleFullScreen()}
      >
        {fullScreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
      </button>
      <button type="button" class="genbot-icon" title="Tải lại GenBot" aria-label="Tải lại GenBot" onClick={reload}>
        <RefreshCw size={15} />
      </button>
      <button type="button" class="genbot-icon" title="Mở app GenBot" aria-label="Mở app GenBot" onClick={() => void openDesktopApp()}>
        <AppWindow size={15} />
      </button>
      <a
        class="genbot-icon"
        title="Mở GenBot trong tab riêng"
        aria-label="Mở GenBot trong tab riêng"
        href={openHref}
        target="_blank"
        rel="noopener noreferrer"
      >
        <ExternalLink size={15} />
      </a>
    </div>
  );

  const inlineBar = fullScreen || toolbarSlot === undefined;

  return (
    <section class="genbot-workspace" ref={workspaceRef} aria-label="GenBot" data-testid="genbot-workspace">
      {inlineBar ? toolbar : toolbarSlot ? createPortal(toolbar, toolbarSlot) : null}
      {showFrame ? (
        <iframe
          key={revision}
          src={info.url}
          title="GenBot"
          allow="clipboard-read; clipboard-write; microphone; camera; fullscreen; display-capture"
          onLoad={() => setLoaded(true)}
        />
      ) : (
        <div class="genbot-offline" data-testid="genbot-offline">
          <h2>{checking ? 'Đang kết nối tới GenBot…' : launching ? 'Đang khởi động app GenBot…' : 'Chưa thấy GenBot đang chạy'}</h2>
          <p>
            {error ||
              (launching
                ? 'Đang chờ GenBot mở cổng 8799… Khung nhúng sẽ tự hiện ngay khi sẵn sàng.'
                : info?.message ||
                  'Mở app GenBot trên máy này để dùng trực tiếp ngay trong AIOS-Lite, hoặc bấm Vẫn tải khung nếu GenBot vừa mới khởi động.')}
          </p>
          <div class="flex flex-wrap justify-center gap-2">
            <button type="button" class="control-button control-accent" onClick={() => void openDesktopApp()}>
              <AppWindow size={14} /> Mở app GenBot
            </button>
            <button type="button" class="control-button" onClick={reload} disabled={checking}>
              <RefreshCw size={14} /> Thử lại
            </button>
            {info && (
              <button
                type="button"
                class="control-button"
                onClick={() => {
                  setLoaded(false);
                  setForceLoad(true);
                }}
              >
                Vẫn tải khung
              </button>
            )}
          </div>
          {info?.url && (
            <p class="hint mono text-[11.5px]">
              Khung nhúng: {info.url}
              {info.directUrl && info.directUrl !== info.url ? ` → ${info.directUrl}` : ''}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
