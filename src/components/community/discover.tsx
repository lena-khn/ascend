import { router } from 'expo-router';
import { useState } from 'react';

import { Groups } from '@/components/community/groups';
import { People } from '@/components/community/people';
import { Icon } from '@/components/icon';
import { Segmented } from '@/components/social';
import { Card, Row, Txt } from '@/components/ui';
import { colors } from '@/theme';

/** Community → Discover: find members (friends, requests, search) and groups to join. */
export function Discover({ me, requests, initial }: { me: string; requests: number; initial?: 'people' | 'groups' }) {
  const [tab, setTab] = useState<'people' | 'groups'>(initial ?? 'people');
  return (
    <>
      <Segmented items={[{ id: 'people', label: `People${requests ? ` · ${requests}` : ''}` }, { id: 'groups', label: 'Groups' }] as const} value={tab} onChange={setTab} />
      {tab === 'people' ? <People me={me} initialTab={requests ? 'requests' : 'find'} /> : (
        <>
          <Groups me={me} />
          <Card onPress={() => router.push('/guilds' as never)} style={{ gap: 4 }}>
            <Row gap={8}><Icon name="shield" size={16} color={colors.accentLight} /><Txt v="headingS">Guilds</Txt></Row>
            <Txt v="bodyS" color={colors.textSecondary}>Small teams that climb the season rankings together. Found one or join with an invite.</Txt>
          </Card>
        </>
      )}
    </>
  );
}
