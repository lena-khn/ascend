import { Groups } from '@/components/community/groups';
import { SignedIn } from '@/components/social';
import { Screen, TopBar } from '@/components/ui';

/** Groups as their own page. Also lives in Community → Discover → Groups. */
export default function Servers() {
  return (
    <Screen>
      <TopBar title="Groups" />
      <SignedIn>{(me) => <Groups me={me} />}</SignedIn>
    </Screen>
  );
}
