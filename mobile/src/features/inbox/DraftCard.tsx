import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import type { MobileDraft } from '../../../../packages/api-types/src/index';
import { errorMessageKey } from '@/api/errors';
import { isMachineError, type MachineApi } from '@/api/machine';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { colors, fontFamily, radius } from '@/theme';

/**
 * The bot's draft, above the composer: Gửi (approve exactly the revision shown), Sửa rồi gửi (edit in place; the edit
 * becomes the next revision and that one is approved), Bỏ (discard). A draft that changed meanwhile is refused by the
 * computer (409 stale_revision): the card says so and `onChanged` reloads the newer one, nothing old is sent.
 */
export type Notice = { tone: 'ok' | 'error'; text: string };

export function DraftCard({ draft, machine, canApprove, onChanged, onNotice }: {
  draft: MobileDraft;
  machine: MachineApi;
  canApprove: boolean;
  /** reload the draft and the messages */
  onChanged: () => void;
  /** shown by the screen, so it outlives the card (an approved draft goes away) */
  onNotice: (n: Notice | null) => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(draft.text);
  const [busy, setBusy] = useState<'send' | 'discard' | null>(null);

  async function act(kind: 'send' | 'discard') {
    setBusy(kind);
    onNotice(null);
    try {
      if (kind === 'send') {
        const edited = editing && text.trim() !== draft.text.trim();
        await machine.approveDraft(draft.id, { expectedRevision: draft.revision, ...(edited ? { text } : {}) });
        onNotice({ tone: 'ok', text: t('draft.sent') });
      } else {
        await machine.discardDraft(draft.id);
        onNotice({ tone: 'ok', text: t('draft.discarded') });
      }
      setEditing(false);
      onChanged();
    } catch (error) {
      onNotice({ tone: 'error', text: t(errorMessageKey(error)) });
      if (isMachineError(error) && (error.kind === 'conflict' || error.kind === 'not_found')) {
        setEditing(false);
        onChanged();
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.card} testID="draft-card">
      <Text variant="caption" color={draft.status === 'needs_review' ? 'warning' : 'accentHover'}>
        {draft.status === 'needs_review' ? t('draft.review') : t('draft.title')}
      </Text>
      {draft.reason ? <Text variant="small" color="textMuted">{t('draft.reason', { reason: draft.reason })}</Text> : null}
      {editing ? (
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          accessibilityLabel={t('draft.editLabel')}
          style={styles.input}
          placeholderTextColor={colors.textMuted}
          testID="draft-input"
        />
      ) : (
        <Text testID="draft-text">{draft.text}</Text>
      )}
      {canApprove ? (
        <View style={styles.actions}>
          <Button
            label={editing ? t('draft.sendEdited') : t('draft.send')}
            onPress={() => void act('send')}
            loading={busy === 'send'}
            disabled={busy !== null || (editing && !text.trim())}
            testID="draft-send"
            style={styles.grow}
          />
          {!editing ? (
            <Button label={t('draft.edit')} variant="secondary" onPress={() => { setText(draft.text); setEditing(true); }} disabled={busy !== null} testID="draft-edit" />
          ) : null}
          <Button label={t('draft.discard')} variant="ghost" onPress={() => void act('discard')} loading={busy === 'discard'} disabled={busy !== null} testID="draft-discard" />
        </View>
      ) : (
        <Text variant="small" color="textMuted">{t('draft.noScope')}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.elevated, borderColor: colors.accent, borderWidth: 1, borderRadius: radius.lg, padding: 12, gap: 8, marginHorizontal: 12, marginBottom: 8 },
  input: { minHeight: 80, color: colors.text, fontFamily: fontFamily.regular, fontSize: 15, backgroundColor: colors.input, borderColor: colors.controlBorder, borderWidth: 1, borderRadius: radius.md, padding: 8, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  grow: { flexGrow: 1 },
});
