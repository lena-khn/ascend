import { Redirect } from 'expo-router';

/** Rank communities became interest servers. */
export default function Communities() {
  return <Redirect href={'/servers' as never} />;
}
