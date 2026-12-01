import { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { errorMessageKey } from '@/api/errors';
import type { MachineApi } from '@/api/machine';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { colors, fontFamily, radius } from '@/theme';
import type { Notice } from './DraftCard';

/** A request id made on the phone: the same one is reused for every retry of one message (the computer dedupes on it). */
export function newRequestId(): string {
  const rand = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  return `${Date.now().toString(36)}-${rand()}${rand()}`;
}

/**
 * The owner types a reply (text only in this version). A double tap or a retry after a network error carries the same
 * `clientRequestId`, so the customer never gets the message twice; changing the text starts a new request.
 */
export function Composer({ conversationId, machine, canReply, onSent, onNotice, makeId = newRequestId }: {
  conversationId: string;
  machine: MachineApi;
  canReply: boolean;
  onSent: () => void;
  onNotice: (n: Notice | null) => void;
  makeId?: () => string;
}) {
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ id: string; text: string } | null>(null);

  if (!canReply) return <Text variant="small" color="textMuted" style={styles.note}>{t('composer.noScope')}</Text>;

  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    if (!pending.current || pending.current.text !== body) pending.current = { id: makeId(), text: body };
    setBusy(true);
    onNotice(null);
    try {
      await machine.send(conversationId, pending.current.id, body);
      pending.current = null;
      setText('');
      onNotice({ tone: 'ok', text: t('composer.sent') });
      onSent();
    } catch (error) {
      onNotice({ tone: 'error', text: `${t(errorMessageKey(error))} ${t('composer.failed')}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.bar}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={t('composer.placeholder')}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={t('composer.label')}
        multiline
        style={styles.input}
        testID="composer-input"
      />
      <Button label={t('composer.send')} onPress={() => void send()} loading={busy} disabled={!text.trim() || busy} testID="composer-send" />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.sidebar },
  input: { flex: 1, minHeight: 44, maxHeight: 140, color: colors.text, fontFamily: fontFamily.regular, fontSize: 15, backgroundColor: colors.input, borderColor: colors.controlBorder, borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: 12, paddingVertical: 10 },
  note: { padding: 12, textAlign: 'center' },
});
