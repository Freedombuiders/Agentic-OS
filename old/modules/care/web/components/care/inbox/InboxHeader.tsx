import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import type { ComponentChildren } from 'preact';
import { Search } from 'lucide-preact';
import { NickPicker } from './NickPicker';
import { ct } from '@modules/care/web/lib/care/i18n';
import type { CareAccountDto } from '@modules/care/web/lib/care/dto';
import type { ZaloUsage } from '@modules/care/web/lib/care/useZaloUsage';

export type InboxTab = 'all' | 'unread' | 'unanswered';
export const INBOX_TABS: readonly InboxTab[] = ['all', 'unread', 'unanswered'];

/**
 * Head of the left column: title, nick picker (connection + today's sent / cap), search and the three filters
 * Tất cả / Chưa đọc / Chưa trả lời. The numbers on the filters come from the list answer, never from local counting.
 */
export function InboxHeader({ accounts, accountId, usage, query, tab, counts, onAccount, onQuery, onTab, extra }: {
  accounts: CareAccountDto[];
  accountId: string;
  usage: ZaloUsage | null;
  query: string;
  tab: InboxTab;
  counts: { unread: number | null; unanswered: number | null };
  onAccount: (id: string) => void;
  onQuery: (q: string) => void;
  onTab: (t: InboxTab) => void;
  /** Small icon controls next to the menu (sound / desktop alerts). */
  extra?: ComponentChildren;
}) {
  return (
    <div class="care-inbox-head">
      <div class="care-inbox-title">
        <h1>Hộp thư</h1>
        <span class="care-inbox-tools">{extra}</span>
      </div>
      <NickPicker accounts={accounts} value={accountId} usage={usage} onChange={onAccount} />
      <Label className="care-inbox-search">
        <span>{ct('bot.list.searchLabel')}</span>
        <span class="care-search">
          <Search size={13} class="care-search-icon" aria-hidden="true" />
          <Input type="search" placeholder={ct('bot.list.searchPlaceholder')} value={query} data-testid="care-search" onInput={(e) => onQuery((e.target as HTMLInputElement).value)} />
        </span>
      </Label>
      <div class="care-seg3" role="group" aria-label={ct('bot.list.filterLabel')}>
        {INBOX_TABS.map((t) => {
          const n = t === 'unread' ? counts.unread : t === 'unanswered' ? counts.unanswered : null;
          return (
            <Button variant="outline" key={t} type="button" aria-pressed={tab === t} className={tab === t ? 'is-on' : ''} data-testid={`care-tab-${t}`} onClick={() => onTab(t)}>
              {ct(`bot.list.${t}`)}{n !== null && n > 0 ? <span class="care-seg3-n"> {n}</span> : null}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
