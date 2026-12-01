// Đội AI · Bot (/bots): embedded GenBot workspace (bots, skills and teams are managed directly inside GenBot).
import { useState } from 'preact/hooks';
import { GenbotWorkspace } from '@/components/GenbotWorkspace';

export default function BotsPage() {
  const [toolbarSlot, setToolbarSlot] = useState<HTMLElement | null>(null);
  return (
    <div class="genbot-page">
      <header class="genbot-header">
        <div class="genbot-header-left">
          <h1 class="m-0 text-[18px] font-semibold">GenBot</h1>
        </div>
        <div class="genbot-header-tools">
          <div ref={setToolbarSlot} />
        </div>
      </header>
      <GenbotWorkspace toolbarSlot={toolbarSlot} />
    </div>
  );
}
