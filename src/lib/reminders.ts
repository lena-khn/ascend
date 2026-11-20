import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { dateKey } from '@/lib/dates';
import { isDone, isScheduled, type Habit, type Prefs } from '@/store/app';

// Local reminders for today's missions, rebuilt whenever missions change or the app opens.
// Respects quiet hours and the user's notification toggles. Web: no-op.

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

const at = (hhmm: string, addMin = 0) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m + addMin, 0, 0);
  return d;
};
const inQuiet = (d: Date, prefs: Prefs) => {
  const t = d.toTimeString().slice(0, 5);
  return prefs.quietStart > prefs.quietEnd ? t >= prefs.quietStart || t < prefs.quietEnd : t >= prefs.quietStart && t < prefs.quietEnd;
};

export async function askPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export async function scheduleToday(state: { habits: Habit[]; completions: Record<string, string[]>; paused: string[]; prefs: Prefs }) {
  if (Platform.OS === 'web') return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const today = dateKey();
  if (state.paused.includes(today) || !state.prefs.notify.missions) return;
  const now = Date.now();
  const open = state.habits.filter((h) => isScheduled(h, today) && !isDone(state, h.id, today));
  const jobs: { date: Date; title: string; body: string }[] = [];
  for (const h of open) {
    const r = h.remind ?? { before: 10, overdue: true };
    if (r.before !== null) jobs.push({ date: at(h.time, -r.before), title: 'Time to show up', body: `${h.title} is coming up. Keep the promise you made to yourself.` });
    if (r.overdue) jobs.push({ date: at(h.time, 120), title: 'Still open', body: `${h.title} is still waiting. Start with five minutes.` });
  }
  if (open.length > 1) jobs.push({ date: at('20:00'), title: 'Your day isn’t over', body: `You have ${open.length} missions left. Start with the easiest one.` });
  for (const j of jobs) {
    if (j.date.getTime() <= now || inQuiet(j.date, state.prefs)) continue;
    await Notifications.scheduleNotificationAsync({ content: { title: j.title, body: j.body }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: j.date } });
  }
}
