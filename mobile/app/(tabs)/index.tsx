import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import type { MobileAttentionItem } from '../../../packages/api-types/src/index';
import { isMachineError } from '@/api/machine';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { Text } from '@/components/Text';
import { useI18n } from '@/i18n';
import { formatDate } from '@/lib/format';
import { useMachine, usePairingState } from '@/pairing/context';
import { colors, radius } from '@/theme';

/**
 * "Cần bạn": what is waiting for the owner on the computer at home (GET /mobile/attention), read only.
 * Approving and replying from here come with T25. Held in the in-memory query cache only.
 */
export default function AttentionScreen() {
  const { t } = useI18n();
  const pairing = usePairingState();
  const machine = useMachine();
  const router = useRouter();
  const paired = pairing.status === 'paired';

  const items = useQuery({
    queryKey: ['machine', 'attention', paired ? pairing.info.machineId : null],
    queryFn: ({ signal }) => machine.attention(signal),
    enabled: paired,
  });

  if (pairing.status === 'loading') return <Screen title={t('tabs.attention')} top><LoadingState /></Screen>;

  if (!paired) {
    return (
      <Screen title={t('tabs.attention')} top>
        <View style={styles.center} testID="not-paired">
          <Ionicons name="desktop-outline" size={40} color={colors.accent} accessible={false} />
          <Text variant="heading" style={styles.text}>{t('attention.notPairedTitle')}</Text>
          <Text color="textMuted" style={styles.text}>{pairing.notice === 'revoked' ? t('settings.machineRevoked') : t('attention.notPairedBody')}</Text>
          <Button label={t('attention.pair')} onPress={() => router.push('/pair')} testID="go-pair" />
        </View>
      </Screen>
    );
  }

  const offline = items.isError && isMachineError(items.error) && items.error.kind === 'offline';
  return (
    <Screen title={t('tabs.attention')} top>
      <FlatList
        data={items.data?.items ?? []}
        keyExtractor={(a) => a.key}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={items.isRefetching} onRefresh={() => void items.refetch()} tintColor={colors.accent} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="caption" color="textMuted">{t('attention.from', { machine: pairing.info.machineLabel })}</Text>
            {items.data && items.data.items.length > 0 ? <Text variant="small" color="textMuted">{t('attention.readOnly')}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          items.isPending ? (
            <LoadingState label={t('attention.loading')} />
          ) : items.isError ? (
            <ErrorState title={offline ? t('attention.offlineTitle') : t('attention.errorTitle')} error={items.error} onRetry={() => void items.refetch()} testID={offline ? 'machine-offline' : 'error'} />
          ) : (
            <EmptyState title={t('attention.emptyTitle')} body={t('attention.emptyBody')} />
          )
        }
        renderItem={({ item }) => <AttentionRow item={item} />}
      />
    </Screen>
  );
}

const SEVERITY_COLOR = { info: 'accent', warn: 'warning', error: 'danger' } as const;
const SEVERITY_ICON = { info: 'checkmark-circle-outline', warn: 'alert-circle-outline', error: 'close-circle-outline' } as const;

function AttentionRow({ item }: { item: MobileAttentionItem }) {
  const { lang } = useI18n();
  return (
    <View style={styles.row} testID={`attention-${item.key}`}>
      <Ionicons name={SEVERITY_ICON[item.severity]} size={22} color={colors[SEVERITY_COLOR[item.severity]]} accessible={false} />
      <View style={styles.flex}>
        <Text weight="medium">{item.title}</Text>
        {item.detail ? <Text variant="small" color="textMuted" numberOfLines={3}>{item.detail}</Text> : null}
        <Text variant="caption" color="textMuted">{formatDate(item.createdAt, lang)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  text: { textAlign: 'center' },
  content: { padding: 16, gap: 10, flexGrow: 1 },
  header: { gap: 4, marginBottom: 4 },
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: 12 },
});
