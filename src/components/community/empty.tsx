import { View } from 'react-native';

import type { IconName } from '@/components/icon';
import { Button, Txt } from '@/components/ui';
import { colors, radius } from '@/theme';

type Action = { label: string; icon?: IconName; onPress: () => void };

/** Empty state for Community lists: icon badge, title, one line of help, up to two actions. */
export function EmptyPanel({ title, body, primary, secondary }: { icon?: IconName; title: string; body: string; primary?: Action; secondary?: Action }) {
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 20, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      <Txt v="headingS" center>{title}</Txt>
      <Txt v="bodyS" color={colors.textSecondary} center style={{ maxWidth: 300 }}>{body}</Txt>
      {(primary || secondary) && (
        // Stacked, full width: labels never get cut off on small phones.
        <View style={{ gap: 8, marginTop: 6, alignSelf: 'stretch' }}>
          {primary && <Button label={primary.label} onPress={primary.onPress} />}
          {secondary && <Button label={secondary.label} kind="secondary" onPress={secondary.onPress} />}
        </View>
      )}
    </View>
  );
}

/** Small reassurance line (encryption, privacy) shown under a list. */
export function PrivacyNote({ text, link, onLink }: { text: string; link?: string; onLink?: () => void }) {
  return (
    <Txt v="caption" color={colors.textTertiary} center style={{ paddingHorizontal: 8 }}>
      {text}{link && onLink ? <>{' '}<Txt v="caption" color={colors.textSecondary} onPress={onLink} accessibilityRole="link" style={{ textDecorationLine: 'underline' }}>{link}</Txt></> : null}
    </Txt>
  );
}
