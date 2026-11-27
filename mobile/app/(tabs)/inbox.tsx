import Ionicons from '@expo/vector-icons/Ionicons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import type { MobileBotLabel, MobileConversation, MobileInboxFilter } from '../../../packages/api-types/src/index';
import { isMachineError } from '@/api/machine';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { Text } from '@/components/Text';
import { useI18n, type MessageKey } from '@/i18n';
import { formatDate } from '@/lib/format';
import { useMachine, usePairingState } from '@/pairing/context';
import { colors, radius } from '@/theme';

const FILTERS: readonly MobileInboxFilter[] = ['all', 'unread', 'unanswered'];

export const LABEL_COLOR: Record<MobileBotLabel, 'warning' | 'success' | 'accentHover' | 'danger' | 'textMuted'> = {
  review: 'warning',
  active: 'success',
  yielded: 'accentHover',
  handoff: 'danger',
  none: 'textMuted',
};

/**
 * "Hộp thư": the customer chats on the computer at home (GET /mobile/inbox), three filters, each row with the state
 * label the computer computed (Chờ bạn duyệt, Bot đang chăm…). A row opens the chat full screen.
 */
export default function InboxScreen() {
  const { t } = useI18n();
  const pairing = usePairingState();
  const machine = useMachine();
  const router = useRouter();
  const [filter, setFilter] = useState<MobileInboxFilter>('all');
  const paired = pairing.status === 'paired';

  const list = useInfiniteQuery({
    queryKey: ['machine', 'inbox', paired ? pairing.info.machineId : null, filter],
    queryFn: ({ pageParam, signal }) => machine.inbox(filter, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: paired,
  });

  if (pairing.status === 'loading') return <Screen title={t('tabs.inbox')} top><LoadingState /></Screen>;
  if (!paired) {
    return (
      <Screen title={t('tabs.inbox')} top>
        <View style={styles.center} testID="not-paired">
          <Ionicons name="chatbubbles-outline" size={40} color={colors.accent} accessible={false} />
          <Text variant="heading" style={styles.text}>{t('attention.notPairedTitle')}</Text>
          <Text color="textMuted" style={styles.text}>{t('inbox.notPairedBody')}</Text>
          <Button label={t('attention.pair')} onPress={() => router.push('/pair')} testID="go-pair" />
        </View>
      </Screen>
    );
  }

  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const offline = list.isError && isMachineError(list.error) && list.error.kind === 'offline';
  return (
    <Screen title={t('tabs.inbox')} top>
      <View style={styles.filters} accessibilityRole="radiogroup" accessibilityLabel={t('inbox.filters')}>
        {FILTERS.map((f) => (
          <Chip key={f} role="radio" label={t(`inbox.filter.${f}` as MessageKey)} selected={filter === f} onPress={() => setFilter(f)} testID={`filter-${f}`} />
        ))}
      </View>
      <FlatList
        data={items}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => void list.refetch()} tintColor={colors.accent} />}
        onEndReached={() => { if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage(); }}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          list.isPending ? (
            <LoadingState label={t('inbox.loading')} />
          ) : list.isError ? (
            <ErrorState title={offline ? t('attention.offlineTitle') : t('inbox.errorTitle')} error={list.error} onRetry={() => void list.refetch()} testID={offline ? 'machine-offline' : 'error'} />
          ) : (
            <EmptyState title={t('inbox.emptyTitle')} body={filter === 'all' ? t('inbox.emptyBody') : t('inbox.emptyFiltered')} />
          )
        }
        renderItem={({ item }) => <ConversationRow item={item} onPress={() => router.push(`/inbox/${encodeURIComponent(item.id)}`)} />}
      />
    </Screen>
  );
}

function ConversationRow({ item, onPress }: { item: MobileConversation; onPress: () => void }) {
  const { t, lang } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('inbox.openLabel', { name: item.title })}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`conversation-${item.id}`}
    >
      <View style={styles.flex}>
        <View style={styles.line}>
          {item.unread ? <View style={styles.dot} accessibilityLabel={t('inbox.unread')} /> : null}
          <Text weight={item.unread ? 'semibold' : 'medium'} numberOfLines={1} style={styles.flex}>{item.title}</Text>
          <Text variant="caption" color="textMuted">{formatDate(item.lastActivityAt, lang)}</Text>
        </View>
        {item.preview ? <Text variant="small" color="textMuted" numberOfLines={2}>{item.preview}</Text> : null}
        <View style={styles.line}>
          <Text variant="caption" color={LABEL_COLOR[item.label]} testID={`label-${item.id}`}>{t(`inbox.label.${item.label}` as MessageKey)}</Text>
          {item.isGroup ? <Text variant="caption" color="textMuted">· {t('inbox.group')}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  text: { textAlign: 'center' },
  filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8, flexWrap: 'wrap' },
  content: { padding: 16, paddingTop: 4, gap: 10, flexGrow: 1 },
  flex: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  row: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: 12, gap: 4 },
  pressed: { opacity: 0.85 },
});
