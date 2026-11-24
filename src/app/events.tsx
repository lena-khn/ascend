import { router } from 'expo-router';

import { Hub } from '@/components/community/challenges';
import { SignedIn } from '@/components/social';
import { IconButton, Screen, TopBar } from '@/components/ui';

/** Community challenges as their own page. Also lives in Community → Challenges. */
export default function Challenges() {
  return (
    <Screen>
      <TopBar title="Challenges" right={<IconButton icon="plus" label="Create a challenge" onPress={() => router.push('/event/new' as never)} />} />
      <SignedIn>{() => <Hub />}</SignedIn>
    </Screen>
  );
}
