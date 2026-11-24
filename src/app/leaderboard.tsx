import { useState } from 'react';
import { View } from 'react-native';

import { Board, MyRow, type Period, type Scope } from '@/components/community/rankings';
import { SignedIn } from '@/components/social';
import { Screen, TopBar, Txt } from '@/components/ui';
import { fetchMyPlace, useLoad } from '@/lib/social';
import { useSession } from '@/lib/session';
import { streak, useApp } from '@/store/app';
import { colors } from '@/theme';

/**
 * The leaderboard: one period switch, one scope switch, a podium for the top three, the rest
 * as a short list — and your own place always pinned at the bottom of the screen.
 */
export default function Leaderboard() {
  const session = useSession();
  const [period, setPeriod] = useState<Period>('week');
  const [scope, setScope] = useState<Scope>('league');
  const me = session?.user.id;
  const mine = useLoad(() => (me && scope !== 'guilds' ? fetchMyPlace(scope, period) : Promise.resolve(null)), [me, scope, period]);
  const name = useApp((s) => s.profile.name);
  const days = useApp((s) => streak(s));

  return (
    <Screen footer={me && mine.data && scope !== 'guilds' ? <MyRow place={mine.data.place} players={mine.data.players} xp={mine.data.xp} name={name} streakDays={days} /> : undefined}>
      <TopBar />
      <View style={{ gap: 4 }}>
        <Txt v="displayM">Leaderboard</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>Earn XP from real missions, keep your streak, climb your league.</Txt>
      </View>
      <SignedIn>{(uid) => <Board me={uid} period={period} setPeriod={setPeriod} scope={scope} setScope={setScope} />}</SignedIn>
    </Screen>
  );
}

