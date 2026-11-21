import { ServerList } from '@/components/server-list';
import { SignedIn } from '@/components/social';
import { Screen, TopBar, Txt } from '@/components/ui';
import { colors } from '@/theme';
/** All interest servers with real member counts and live activity. */
export default function Servers() {
  return (
    <Screen>
      <TopBar title="Servers" />
      <SignedIn>{(me) => <List me={me} />}</SignedIn>
    </Screen>
  );
}

function List({ me }: { me: string }) {
  return (
    <>
      <Txt v="bodyM" color={colors.textSecondary}>Find your people. Each server has channels for chat, missions, fitness and support.</Txt>
      <ServerList me={me} />
    </>
  );
}
