import { People } from '@/components/community/people';
import { SignedIn } from '@/components/social';
import { Screen, TopBar } from '@/components/ui';

/** Friends as their own page. Also lives in Community → Discover → People. */
export default function Friends() {
  return (
    <Screen>
      <TopBar title="Friends" />
      <SignedIn>{(me) => <People me={me} />}</SignedIn>
    </Screen>
  );
}
