import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { Inbox } from '@/components/community/messages';
import { Icon } from '@/components/icon';
import { SignedIn } from '@/components/social';
import { Screen, TopBar } from '@/components/ui';
import { colors } from '@/theme';

/** Inbox as its own page (opened from notifications and links). Also lives in Community → Messages. */
export default function Messages() {
  return (
    <Screen>
      <TopBar title="Messages" right={<Pressable accessibilityLabel="Encryption and privacy" onPress={() => router.push('/security' as never)} style={{ width: 40, alignItems: 'center' }}><Icon name="lock" size={18} color={colors.textSecondary} /></Pressable>} />
      <SignedIn>{(me) => <Inbox me={me} />}</SignedIn>
    </Screen>
  );
}
