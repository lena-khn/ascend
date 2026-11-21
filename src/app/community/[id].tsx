import { Redirect, useLocalSearchParams } from 'expo-router';

import { serverById } from '@/data/servers';

/** Old community links open the matching server, or the server list. */
export default function CommunityRedirect() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={(serverById(id ?? '') ? `/server/${id}` : id === 'camp' ? '/server/beginners' : '/servers') as never} />;
}
