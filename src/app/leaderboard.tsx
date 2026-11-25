import { useState } from 'react';

import { Board, shareRanking, useBoard, YourPlace, type Period, type Scope } from '@/components/community/rankings';
import { SignedIn } from '@/components/social';
import { IconButton, Screen, TopBar } from '@/components/ui';
import { useAuth } from '@/lib/session';

/**
 * The leaderboard: Today / Week / Month / All time, a scope switch, a crowned podium for the top
 * three, the full list below — and your own position pinned to the bottom of the screen.
 */
export default function Leaderboard() {
  const auth = useAuth();
  if (auth.status === 'signedIn' && auth.userId) return <LeaderboardScreen me={auth.userId} />;
  // Restoring, offline or signed out: the shared gate shows the right state (or sends you to log in).
  return <Screen><TopBar title="Leaderboard" /><SignedIn>{() => null}</SignedIn></Screen>;
}

function LeaderboardScreen({ me }: { me: string }) {
  const [period, setPeriod] = useState<Period>('week');
  const [scope, setScope] = useState<Scope>('league');
  const [note, setNote] = useState<string | null>(null);
  const board = useBoard(me, scope, period);
  const share = async () => setNote(await shareRanking(board.data?.mine ?? null, scope, period));
  const footer = scope !== 'guilds' && board.data && board.data.rows.length > 0
    ? <YourPlace mine={board.data.mine} rows={board.data.rows} period={period} pinned me={me} />
    : undefined;

  return (
    <Screen footer={footer}>
      <TopBar title="Leaderboard" right={<IconButton icon="share" label="Share your ranking" onPress={share} />} />
      <Board me={me} board={board} period={period} setPeriod={setPeriod} scope={scope} setScope={setScope} note={note} />
    </Screen>
  );
}
