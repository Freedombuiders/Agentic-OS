import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import type { ApiMachine } from '../../packages/api-types/src/index';
import { errorMessageKey } from '@/api/errors';
import { useApi } from '@/auth/context';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { usePairingState, usePairingStore } from '@/pairing/context';
import { colors, radius } from '@/theme';

/**
 * Pick one of the account's computers (GET /machines) and pair with it: ticket from the cloud, then
 * POST /mobile/pair at the computer's tunnel. A computer with its phone link off cannot be picked.
 */
export default function PairScreen() {
  const t = useT();
  const api = useApi();
  const pairing = usePairingStore();
  const state = usePairingState();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const machines = useQuery({ queryKey: ['machines'], queryFn: ({ signal }) => api.listMachines(signal) });
  const currentId = state.status === 'paired' ? state.info.machineId : null;

  async function pair(m: ApiMachine) {
    setBusyId(m.id);
    setError(null);
    setDone(null);
    const out = await pairing.pair(m, Constants.deviceName?.trim() || t('pair.defaultLabel'));
    setBusyId(null);
    if (out.type === 'error') {
      setError(`${t('pair.failed')} ${t(errorMessageKey(out.error))}`);
      void machines.refetch();
      return;
    }
    setDone(t('pair.done', { name: out.info.machineLabel }));
    void queryClient.invalidateQueries({ queryKey: ['machine'] });
    if (router.canGoBack()) router.back();
  }

  return (
    <Screen>
      <FlatList
        data={machines.data?.items ?? []}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text color="textMuted">{t('pair.intro')}</Text>
            {error ? <Text color="danger" accessibilityRole="alert" testID="pair-error">{error}</Text> : null}
            {done ? <Text color="success" accessibilityLiveRegion="polite" testID="pair-done">{done}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          machines.isPending ? (
            <LoadingState label={t('pair.loading')} />
          ) : machines.isError ? (
            <ErrorState title={t('pair.errorTitle')} error={machines.error} onRetry={() => void machines.refetch()} />
          ) : (
            <EmptyState title={t('pair.emptyTitle')} body={t('pair.emptyBody')} />
          )
        }
        renderItem={({ item }) => (
          <MachineRow machine={item} current={item.id === currentId} busy={busyId === item.id} disabled={busyId !== null} onPair={() => void pair(item)} />
        )}
      />
    </Screen>
  );
}

function MachineRow({ machine, current, busy, disabled, onPair }: { machine: ApiMachine; current: boolean; busy: boolean; disabled: boolean; onPair: () => void }) {
  const t = useT();
  const reachable = machine.online && !!machine.tunnelUrl;
  return (
    <View style={styles.row} testID={`machine-${machine.id}`}>
      <Ionicons name="desktop-outline" size={24} color={reachable ? colors.accent : colors.textMuted} accessible={false} />
      <View style={styles.flex}>
        <Text weight="medium">{machine.label}</Text>
        <Text variant="caption" color={reachable ? 'success' : 'textMuted'}>{current ? t('pair.current') : reachable ? t('pair.online') : t('pair.offline')}</Text>
      </View>
      <Button
        label={t('pair.button')}
        accessibilityLabel={t('pair.buttonLabel', { name: machine.label })}
        variant={current ? 'secondary' : 'primary'}
        disabled={!reachable || disabled}
        loading={busy}
        onPress={onPair}
        testID={`pair-${machine.id}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10, flexGrow: 1 },
  header: { gap: 10, marginBottom: 6 },
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: 12 },
});
