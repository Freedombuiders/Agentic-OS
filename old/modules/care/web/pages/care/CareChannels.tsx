import { Button } from '@/components/ui/button';
import { Link } from 'wouter-preact';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { useEffect, useState } from 'preact/hooks';
import { CarePageHeader as PageHeader } from '@modules/care/web/components/care/CarePageHeader';
import { AdvancedPanel } from '@modules/care/web/components/care-channels/AdvancedPanel';
import { AccountCard } from '@modules/care/web/components/care-channels/ChannelCards';
import { CannedSection } from '@modules/care/web/components/care-channels/CannedSection';
import { RulesSection } from '@modules/care/web/components/care-channels/RulesSection';
import { careApi } from '@modules/care/web/lib/care/client';
import type { CareAccountDto } from '@modules/care/web/lib/care/dto';
import type { CareAssignmentDto, CareHoldDto, CareSwitchDto } from '@modules/care/server/api/dto-ops';
import { cc } from '@modules/care/web/lib/care-channels/i18n';
import { useFetch } from '@/lib/useFetch';
import '@modules/care/web/styles/care.css';
import '@modules/care/web/styles/care-channels.css';
import '@modules/care/web/styles/care-redesign.css';
import { pickerBots, type BotLike } from '@/lib/bots';

type BotRow = BotLike & { name?: string };

/** Scrolls to `#rules`, `#advanced`, ... once the page has content (and again when the hash changes). */
function useHashScroll(ready: boolean): void {
  useEffect(() => {
    const go = () => {
      const id = window.location.hash.replace(/^#/, '');
      if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
    };
    if (ready) go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, [ready]);
}

export function CareChannels() {
  const agents = useFetch<{ items?: BotRow[]; agents?: BotRow[] }>('/api/agents', 60_000);

  const [careAccounts, setCareAccounts] = useState<CareAccountDto[]>([]);
  const [coreRules, setCoreRules] = useState<CareAssignmentDto[]>([]);
  const [switches, setSwitches] = useState<CareSwitchDto[]>([]);
  const [holds, setHolds] = useState<CareHoldDto[]>([]);
  const [careLoaded, setCareLoaded] = useState(false);
  const [reload, setReload] = useState(0);
  const [advancedOpen, setAdvancedOpen] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    Promise.allSettled([careApi.accounts(), careApi.assignments(), careApi.switches(), careApi.holds()]).then(([a, r, s, h]) => {
      if (!live) return;
      if (a.status === 'fulfilled') setCareAccounts(a.value.items);
      if (r.status === 'fulfilled') setCoreRules(r.value.items);
      if (s.status === 'fulfilled') setSwitches(s.value.items);
      if (h.status === 'fulfilled') setHolds(h.value.items);
      setCareLoaded(true);
    });
    return () => { live = false; };
  }, [reload]);

  // only GenBot bots that have a key (Open AgenticOS runs every agent on GenBot)
  const agentOptions = pickerBots(agents.data).map((a) => ({ id: a.id, name: a.name ?? a.id }));
  useHashScroll(careLoaded);

  const changed = () => setReload((n) => n + 1);
  const assign = () => { window.location.href = '/m/care/rules'; };
  const advanced = advancedOpen ?? (holds.length > 0 || window.location.hash === '#advanced');
  const noChannels = careLoaded && careAccounts.length === 0;

  return (
    <div class="care-page module-fill" data-testid="care-channels">
      <PageHeader compact breadcrumb={cc('breadcrumb')} title={cc('title')} />
      <div class="care-scroll-page">
        <div class="cch-page">
          <p class="cch-intro">{cc('intro')}</p>

          <section class="cch-section" aria-labelledby="cch-accounts-h" data-testid="cch-accounts">
            <div class="cch-section-head"><h2 id="cch-accounts-h" class="cch-h2">{cc('accounts.title')}</h2></div>
            {noChannels && <div class="cch-empty" data-testid="cch-no-channels">{cc('accounts.empty')}<p>{cc('accounts.emptyHint')}</p><Button asChild className="mt-4"><Link href="/connections">Kết nối kênh</Link></Button></div>}
            <div class="cch-cards">
              {careAccounts.map((a) => <AccountCard key={a.id} account={a} rules={coreRules} onChanged={changed} onAssign={assign} />)}
            </div>
          </section>

          <div id="rules" class="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-5"><div><h2 class="text-base font-semibold">Quy tắc trả lời</h2><p class="text-sm text-muted-foreground">Chọn agent, điều kiện áp dụng và chế độ duyệt trước khi gửi.</p></div><Button asChild variant="outline"><Link href="/m/care/rules">Quản lý quy tắc</Link></Button></div>

          <div class="cch-split">
            <CannedSection />
          </div>

          <Collapsible className="cch-section" open={advanced} onOpenChange={setAdvancedOpen} id="advanced" data-testid="care-advanced">
            <CollapsibleTrigger className="cch-h2" style={{ cursor: 'pointer' }}>{cc('advanced.title')}</CollapsibleTrigger><CollapsibleContent>
            <p class="cch-note">{cc('advanced.hint')}</p>
            <AdvancedPanel switches={switches} holds={holds} onChanged={changed} />
          </CollapsibleContent></Collapsible>
        </div>
      </div>
    </div>
  );
}
