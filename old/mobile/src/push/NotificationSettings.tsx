import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { errorMessageKey } from '@/api/errors';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useMachine, usePairingState } from '@/pairing/context';
import { colors, fontFamily, radius } from '@/theme';
import { usePush } from './context';
import { disablePush, enablePush, loadPushPrefs, normaliseTime, saveQuietHours, type PushPrefs } from './push';

/** Settings › Thông báo: on/off and quiet hours. Says plainly what a notification contains (nothing about customers). */
export function NotificationSettings() {
  const t = useT();
  const { adapter, storage } = usePush();
  const machine = useMachine();
  const pairing = usePairingState();
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  const [start, setStart] = useState('22:00');
  const [end, setEnd] = useState('07:00');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    void loadPushPrefs(storage).then((p) => {
      if (!live) return;
      setPrefs(p);
      if (p.quietHours) { setStart(p.quietHours.start); setEnd(p.quietHours.end); }
    });
    return () => { live = false; };
  }, [storage]);

  if (pairing.status !== 'paired') return <View style={styles.card}><Text color="textMuted">{t('notify.needPair')}</Text></View>;
  if (!prefs) return null;

  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      const ok = await fn();
      if (ok) setMessage({ tone: 'ok', text: ok });
      setPrefs(await loadPushPrefs(storage));
    } catch (error) {
      setMessage({ tone: 'error', text: `${t('notify.failed')} ${t(errorMessageKey(error))}` });
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => run(async () => {
    if (prefs.enabled) {
      await disablePush({ machine, storage });
      return null;
    }
    const r = await enablePush({ adapter, machine, storage });
    if (r === 'denied') { setMessage({ tone: 'error', text: t('notify.denied') }); return null; }
    if (r === 'unsupported') { setMessage({ tone: 'error', text: t('notify.unavailable') }); return null; }
    return null;
  });

  const saveQuiet = (clear: boolean) => run(async () => {
    if (clear) {
      await saveQuietHours({ adapter, machine, storage }, null);
      return t('notify.quietSaved');
    }
    const s = normaliseTime(start);
    const e = normaliseTime(end);
    if (!s || !e) { setMessage({ tone: 'error', text: t('notify.badTime') }); return null; }
    setStart(s);
    setEnd(e);
    await saveQuietHours({ adapter, machine, storage }, { start: s, end: e });
    return t('notify.quietSaved');
  });

  return (
    <View style={styles.card} testID="notify-section">
      <Text weight="medium" testID="notify-state">{prefs.enabled ? t('notify.on') : t('notify.off')}</Text>
      <Text variant="small" color="textMuted">{t('notify.privacy')}</Text>
      <Button
        label={prefs.enabled ? t('notify.disable') : t('notify.enable')}
        variant={prefs.enabled ? 'secondary' : 'primary'}
        onPress={() => void toggle()}
        loading={busy}
        testID="notify-toggle"
      />
      <Text weight="medium">{t('notify.quiet')}</Text>
      <Text variant="small" color="textMuted">{t('notify.quietHint')}</Text>
      <View style={styles.row}>
        <View style={styles.field}>
          <Text variant="caption" color="textMuted">{t('notify.quietStart')}</Text>
          <TextInput value={start} onChangeText={setStart} accessibilityLabel={t('notify.quietStart')} style={styles.input} keyboardType="numbers-and-punctuation" maxLength={5} testID="quiet-start" />
        </View>
        <View style={styles.field}>
          <Text variant="caption" color="textMuted">{t('notify.quietEnd')}</Text>
          <TextInput value={end} onChangeText={setEnd} accessibilityLabel={t('notify.quietEnd')} style={styles.input} keyboardType="numbers-and-punctuation" maxLength={5} testID="quiet-end" />
        </View>
      </View>
      <View style={styles.row}>
        <Button label={t('notify.quietSave')} variant="secondary" onPress={() => void saveQuiet(false)} disabled={busy} testID="quiet-save" />
        {prefs.quietHours ? <Button label={t('notify.quietClear')} variant="ghost" onPress={() => void saveQuiet(true)} disabled={busy} testID="quiet-clear" /> : null}
      </View>
      {message ? <Text variant="small" color={message.tone === 'ok' ? 'success' : 'danger'} accessibilityLiveRegion="polite" testID="notify-message">{message.text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: radius.xl, padding: 14 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  field: { gap: 4 },
  input: { minWidth: 96, minHeight: 44, color: colors.text, fontFamily: fontFamily.regular, fontSize: 15, backgroundColor: colors.input, borderColor: colors.controlBorder, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12 },
});
