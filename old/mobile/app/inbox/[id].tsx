import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState, FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import type { MobileBotMode, MobileConversationResponse, MobileMessage } from '../../../packages/api-types/src/index';
import { errorMessageKey } from '@/api/errors';
import { isMachineError } from '@/api/machine';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/States';
import { Text } from '@/components/Text';
import { ChatFeed, POLL_MS } from '@/features/inbox/chat-feed';
import { Composer } from '@/features/inbox/Composer';
import { DraftCard, type Notice } from '@/features/inbox/DraftCard';
import { useI18n, type MessageKey } from '@/i18n';
import { formatTime } from '@/lib/format';
import { useMachine, usePairingState } from '@/pairing/context';
import { colors, radius } from '@/theme';

const MODES: readonly MobileBotMode[] = ['auto', 'draft', 'off'];

/**
 * One chat, full screen: the bot mode at the top, the history (older on scroll up, newer by asking every 5 seconds
 * while open), the bot's draft above the composer with Gửi / Sửa rồi gửi / Bỏ, and the composer.
 */
export default function ChatScreen() {
  const { t } = useI18n();
  const params = useLocalSearchParams<{ id: string }>();
  const id = String(params.id ?? '');
  const machine = useMachine();
  const pairing = usePairingState();
  const queryClient = useQueryClient();
  const scopes = pairing.status === 'paired' ? pairing.info.scopes : [];
  const [notice, setNotice] = useState<Notice | null>(null);

  const feed = useMemo(() => new ChatFeed(machine, id), [machine, id]);
  const messages = useSyncExternalStore(feed.subscribe, feed.getState, feed.getState);
  const conv = useQuery({ queryKey: ['machine', 'conversation', id], queryFn: ({ signal }) => machine.conversation(id, signal), enabled: !!id });
  const draft = useQuery({ queryKey: ['machine', 'draft', id], queryFn: ({ signal }) => machine.draft(id, signal), enabled: !!id });

  const refreshAll = useCallback(() => {
    void feed.poll();
    void draft.refetch();
    void queryClient.invalidateQueries({ queryKey: ['machine', 'inbox'] });
    void queryClient.invalidateQueries({ queryKey: ['machine', 'attention'] });
  }, [feed, draft, queryClient]);

  useEffect(() => { void feed.load(); }, [feed]);

  // new messages while the chat is open: only newer than the newest held, every 5 s, not while the app is in the background
  useEffect(() => {
    let active = AppState.currentState !== 'background';
    const sub = AppState.addEventListener('change', (s) => { active = s === 'active'; });
    const timer = setInterval(() => {
      if (!active) return;
      void feed.poll();
      void draft.refetch();
    }, POLL_MS);
    return () => { clearInterval(timer); sub.remove(); };
  }, [feed, draft.refetch]); // eslint-disable-line react-hooks/exhaustive-deps

  const [modeBusy, setModeBusy] = useState(false);
  async function changeMode(mode: MobileBotMode) {
    if (modeBusy || conv.data?.mode === mode) return;
    setModeBusy(true);
    setNotice(null);
    try {
      const res = await machine.setMode(id, mode);
      queryClient.setQueryData<MobileConversationResponse>(['machine', 'conversation', id], res);
      setNotice({ tone: 'ok', text: t('chat.modeChanged', { mode: t(`chat.mode.${mode}` as MessageKey) }) });
    } catch (error) {
      setNotice({ tone: 'error', text: `${t('chat.modeFailed')} ${t(errorMessageKey(error))}` });
    } finally {
      setModeBusy(false);
    }
  }

  const title = conv.data?.conversation.title || t('chat.title');
  const header = <Stack.Screen options={{ title }} />;

  if (messages.status === 'loading') return <Screen>{header}<LoadingState label={t('chat.loading')} /></Screen>;
  if (messages.status === 'error') {
    const offline = isMachineError(messages.error) && messages.error.kind === 'offline';
    return (
      <Screen>
        {header}
        <ErrorState title={offline ? t('attention.offlineTitle') : t('chat.errorTitle')} error={messages.error} onRetry={() => void feed.load()} testID={offline ? 'machine-offline' : 'error'} />
      </Screen>
    );
  }

  const isGroup = conv.data?.conversation.isGroup ?? false;
  const newestFirst = [...messages.items].reverse();
  return (
    <Screen>
      {header}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        {conv.data && !isGroup ? (
          <View style={styles.modes} accessibilityRole="radiogroup" accessibilityLabel={t('chat.modeLabel')}>
            <Text variant="caption" color="textMuted">{t('chat.modeLabel')}</Text>
            <View style={styles.modeRow}>
              {MODES.map((m) => (
                <Chip key={m} role="radio" label={t(`chat.mode.${m}` as MessageKey)} selected={conv.data!.mode === m} onPress={() => void changeMode(m)} testID={`mode-${m}`} />
              ))}
            </View>
          </View>
        ) : null}
        {isGroup ? <Text variant="small" color="textMuted" style={styles.groupNote}>{t('chat.group')}</Text> : null}
        <FlatList
          inverted
          data={newestFirst}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text color="textMuted" style={styles.empty}>{t('chat.empty')}</Text>}
          ListFooterComponent={
            messages.olderCursor ? (
              <Button label={t('chat.older')} variant="ghost" onPress={() => void feed.loadOlder()} loading={messages.loadingOlder} testID="load-older" />
            ) : undefined
          }
          renderItem={({ item }) => <Bubble message={item} showName={isGroup} />}
        />
        {notice ? (
          <Text variant="small" color={notice.tone === 'ok' ? 'success' : 'danger'} accessibilityLiveRegion="polite" style={styles.notice} testID="chat-notice">{notice.text}</Text>
        ) : null}
        {draft.data?.draft ? (
          <DraftCard key={draft.data.draft.id} draft={draft.data.draft} machine={machine} canApprove={scopes.includes('approve')} onChanged={refreshAll} onNotice={setNotice} />
        ) : null}
        <Composer conversationId={id} machine={machine} canReply={scopes.includes('reply')} onSent={refreshAll} onNotice={setNotice} />
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Bubble({ message, showName }: { message: MobileMessage; showName: boolean }) {
  const { t } = useI18n();
  const mine = message.direction === 'out';
  const who = mine ? t(`chat.sender.${message.senderRole}` as MessageKey) : showName ? message.senderName : null;
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]} testID={`message-${message.id}`}>
      {who ? <Text variant="caption" color={message.senderRole === 'agent' ? 'accentHover' : 'textMuted'}>{who}</Text> : null}
      {message.deleted ? (
        <Text color="textMuted">{t('chat.deleted')}</Text>
      ) : (
        <>
          {message.text ? <Text>{message.text}</Text> : null}
          {message.hasAttachments ? <Text variant="small" color="textMuted">{t('chat.attachment')}</Text> : null}
        </>
      )}
      <Text variant="caption" color="textMuted" style={styles.time}>{formatTime(message.sentAt)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  modes: { paddingHorizontal: 12, paddingTop: 8, gap: 4 },
  modeRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  groupNote: { paddingHorizontal: 12, paddingTop: 8 },
  list: { padding: 12, gap: 8, flexGrow: 1 },
  empty: { textAlign: 'center', padding: 24 },
  bubble: { maxWidth: '85%', borderRadius: radius.xl, padding: 10, gap: 2, borderWidth: 1 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.accentSoft, borderColor: colors.accent },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.card, borderColor: colors.border },
  time: { alignSelf: 'flex-end' },
  notice: { paddingHorizontal: 12, paddingBottom: 6 },
});
