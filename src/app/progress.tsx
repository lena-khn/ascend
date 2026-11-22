import { Redirect } from 'expo-router';

/** Progress now lives on the Habits page; old links land there. */
export default function ProgressRedirect() {
  return <Redirect href="/habits" />;
}
