import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BellOff } from 'lucide-preact';
import { useMemo } from 'preact/hooks';
import { Avatar } from './inbox/Avatar';
import { snoozeUntilText, waitText } from './inbox/format';
import { relTime } from '@modules/care/web/lib/care/timeFormat';
import { conversationTitle } from '@modules/care/web/lib/care/title';
import { ct } from '@modules/care/web/lib/care/i18n';
import { unreadCount, waitMinutes, waitTone } from '@modules/care/web/lib/care/inboxView';
import { stateChip } from '@modules/care/web/lib/care/botView';
import type { AgentLite } from '@modules/care/web/lib/care/useInboxExtras';
import type { CareAccountDto, CareConversationDto } from '@modules/care/web/lib/care/dto';

export function ConversationRow({ conversation: c, account, agents: _agents, waitThresholdMin, nowMs, active, showAccount, onSelect }: {
  conversation: CareConversationDto;
  account: CareAccountDto | undefined;
  agents: AgentLite[];
  /** Owner's wait threshold (minutes): amber after it, red from 3x. */
  waitThresholdMin: number;
  nowMs: number;
  active: boolean;
  showAccount: boolean;
  onSelect: () => void;
}) {
  const unread = c.localUnread || c.remoteUnreadCount > 0;
  const unreadN = unreadCount(c);
  const title = conversationTitle(c.title) || ct('list.untitled');
  const paused = c.isPaused && (c.pausedUntilMs === null || c.pausedUntilMs > nowMs);
  const w = c.workflow;
  const chips = useMemo(() => {
    if (!w) return null;
    return { tone: w.status === 'open' ? waitTone(c.waitingSinceMs, nowMs, waitThresholdMin) : null };
  }, [w, c.waitingSinceMs, nowMs, waitThresholdMin]);
  // T07: ONE state label, computed by the server (workflow.bot.label); the browser only names it.
  const state = stateChip(w?.bot?.label);

  return (
    <Button variant="ghost"
      type="button"
      className={`care-row care-conv${active ? ' is-active' : ''}${unread ? ' is-unread' : ''}`}
      aria-current={active ? 'true' : undefined}
      data-conversation-id={c.id}
      data-status={w?.status}
      data-bot-state={w?.bot?.label}
      onClick={onSelect}
    >
      <Avatar id={c.id} title={title} channel={c.channel} url={c.avatarUrl} />
      <span class="care-conv-main">
        <span class="care-row-top">
          <span class="care-row-title">{title}</span>
          <span class="care-row-time">{relTime(c.lastActivityMs)}</span>
        </span>
        <span class="care-row-top">
          {c.lastMessagePreview ? (
            <span class="care-row-preview" data-testid="care-row-preview">
              {c.lastMessagePreview.direction === 'out' ? ct('list.you') : ''}{c.lastMessagePreview.text}
            </span>
          ) : <span class="care-row-preview" />}
          {unreadN > 0 && <span class="care-unread-n" role="img" aria-label={c.remoteUnreadCount > 0 ? ct('list.remoteUnread', { n: unreadN }) : ct('list.unreadBadge')}>{unreadN}</span>}
        </span>
        <span class="care-row-meta">
          {state && <Badge variant="secondary" className={`care-chip care-state is-state-${state.tone}`} data-testid="care-state-chip" data-state={state.tone}>{state.text}</Badge>}
          {showAccount && account && <span class="care-row-account" title={account.label}>{account.label}</span>}
          {c.kind !== 'direct' && c.kind !== 'email_thread' && <Badge variant="secondary" className="care-chip">{ct(`kind.${c.kind}`)}</Badge>}
          {chips ? (
            <>
              {chips.tone && c.waitingSinceMs !== null && (
                <Badge variant="secondary" className={`care-chip is-wait-${chips.tone}`} data-testid="care-wait-chip" data-tone={chips.tone} title={ct('list.waitingSince', { time: new Date(c.waitingSinceMs).toLocaleString('vi-VN') })}>
                  {chips.tone === 'late' ? ct('inbox2.wait.late', { wait: waitText(waitMinutes(c.waitingSinceMs, nowMs)) }) : ct('inbox2.wait.chip', { wait: waitText(waitMinutes(c.waitingSinceMs, nowMs)) })}
                </Badge>
              )}
              {w?.status === 'snoozed' && w.snoozedUntilMs !== null && <Badge variant="secondary" className="care-chip is-snooze" data-testid="care-snooze-chip">{ct('inbox2.snooze.until', { when: snoozeUntilText(w.snoozedUntilMs, nowMs) })}</Badge>}
            </>
          ) : (
            c.waitingSinceMs !== null && <Badge variant="secondary" className="care-chip is-waiting" title={ct('list.waitingSince', { time: new Date(c.waitingSinceMs).toLocaleString('vi-VN') })}>{ct('filters.waiting')}</Badge>
          )}
          {paused && !w && <Badge variant="secondary" className="care-chip">{ct('list.paused')}</Badge>}
          {c.isOptedOut && <Badge variant="secondary" className="care-chip is-error"><BellOff size={9} aria-hidden="true" /> {ct('list.optedOut')}</Badge>}
          {c.status && c.status !== 'active' && <Badge variant="secondary" className="care-chip">{c.status}</Badge>}
        </span>
      </span>
    </Button>
  );
}
