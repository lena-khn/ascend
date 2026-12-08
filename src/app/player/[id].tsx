import { useLocalSearchParams } from 'expo-router';

import { ProfileView } from '@/components/community/profile-view';
import { SignedIn } from '@/components/social';
import { Screen, TopBar } from '@/components/ui';

/** Someone's Community profile: posts, progress they chose to share, and follow / message / friend actions. */
export default function Player() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <TopBar title="Profile" />
      <SignedIn>{(me) => <ProfileView id={id!} me={me} />}</SignedIn>
    </Screen>
  );
}
