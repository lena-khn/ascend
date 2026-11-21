import { Redirect } from 'expo-router';

/** Sample groups were replaced by real guilds. */
export default function GroupRedirect() {
  return <Redirect href={'/guilds' as never} />;
}
