import { Redirect } from 'expo-router';

/** The habit tracker lives in Journey → Habits now. Old links, reminders and notifications land there. */
export default function HabitsRedirect() {
  return <Redirect href={'/journey?s=habits' as never} />;
}
