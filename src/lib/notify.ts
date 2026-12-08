import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';

import { missedRun } from '@/lib/adapt';
import { addDays, dateKey, fromKey, weekday } from '@/lib/dates';
import { doneInWeek, isActiveOn, isFlexible, MILESTONES, plannedOn, streakOf, target, weekStart } from '@/lib/habits';
import { inbox as fetchInbox } from '@/lib/chat';
import { history as challengeHistory, me as challengeMe } from '@/lib/challenges';
import { openFromPush } from '@/lib/push';
import { planQuitNotifications } from '@/lib/quit-core';
import { fetchEvents, fetchFeed, fetchFriends, fetchMyLeague, fetchMyPlace, fetchNotes, leagueById, markNotesRead, noteText, online, saveMyProfile } from '@/lib/social';
import { levelFromXp } from '@/lib/xp';
import { dayStats, isDone, isSkipped, totalXp, useApp, type Habit, type NotiCat } from '@/store/app';

// The notification engine. Everything here comes from the user's real records and settings.
//  - planReminders(): the day's reminders as data (pure), personalised and filtered.
//  - scheduleAll(): turns today's and tomorrow's plan into real local notifications. Each has
//    a stable identifier, and the whole set is rebuilt on every change, so nothing duplicates.
//  - syncInbox(): when the app opens, reminders whose time has passed (and are still relevant)
//    and computed updates (weekly report, comeback, level close) land in the notification centre.
//  - syncCommunity(): friend requests, messages, friends' milestones, leaderboard moves (online only).
//  - useNotificationRouting(): tapping a notification opens the right screen.

type S = ReturnType<typeof useApp.getState>;
export type Plan = { key: string; cat: NotiCat; at: Date; title: string; body: string; href: string; priority: number; kind: string };

export const CAT_LABEL: Record<NotiCat, string> = { tasks: 'Tasks', streaks: 'Streaks', motivation: 'Motivation', progress: 'Progress', community: 'Community', rankings: 'Rankings', premium: 'Premium' };

const CAP = { light: 3, balanced: 6, full: 9 } as const;
const KINDS_BY_FREQ = {
  light: ['morning', 'cutoff', 'commitment', 'comeback'],
  balanced: ['morning', 'cutoff', 'commitment', 'comeback', 'habit', 'evening', 'weekly'],
  full: ['morning', 'cutoff', 'commitment', 'comeback', 'habit', 'evening', 'weekly', 'tasks'],
} as const;

const fromMin = (m: number) => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String((((m % 1440) + 1440) % 1440) % 60).padStart(2, '0')}`;
/** A wall-clock time on a given local date. Built with local setHours, so time zones and DST are handled by the OS. */
function at(date: string, hhmm: string, addMin = 0) {
  const d = fromKey(date);
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m + addMin, 0, 0);
  return d;
}
export function inQuiet(d: Date, quietStart: string, quietEnd: string) {
  const t = d.toTimeString().slice(0, 5);
  return quietStart > quietEnd ? t >= quietStart || t < quietEnd : t >= quietStart && t < quietEnd;
}

/** When you usually complete a habit (median of the last check-ins), if there's enough history. */
export function typicalTime(h: Habit, s: Pick<S, 'habitLogs' | 'completedAt'>): string | null {
  const mins = Object.entries(s.habitLogs)
    .filter(([k, l]) => k.startsWith(`${h.id}:`) && !l.late)
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, 10)
    .map(([, l]) => { const d = new Date(l.at); return d.getHours() * 60 + d.getMinutes(); })
    .sort((a, b) => a - b);
  if (mins.length < 4) return null;
  return fromMin(mins[Math.floor(mins.length / 2)]);
}

/** Usually done before mid-afternoon on most recent days? Then skip the extra "tasks waiting" nudge. */
function finishesEarly(s: S) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(dateKey(), -1 - i));
  const full = days.filter((d) => { const st = dayStats(s, d); return st.planned > 0 && st.done >= st.planned; });
  const early = full.filter((d) => s.habits.every((h) => { const t = s.completedAt[`${h.id}:${d}`]; return !t || new Date(t).toTimeString().slice(0, 5) < s.notif.tasks; }));
  return early.length >= 5;
}

const nextMs = (n: number) => (MILESTONES as readonly number[]).find((m) => m > n);

/** Every reminder for a date, personalised from real data, before time/quiet/pause filtering. */
export function planReminders(s: S, date: string): Plan[] {
  const n = s.notif;
  const today = dateKey();
  const isToday = date === today;
  if (s.paused.includes(date)) return [];
  const fixed = s.habits.filter((h) => plannedOn(h, date) && !isSkipped(s, h.id, date) && !isDone(s, h.id, date));
  const flex = s.habits.filter((h) => isFlexible(h) && isActiveOn(h, date) && !isDone(s, h.id, date) && doneInWeek(h, s, date) < target(h));
  const open = [...fixed, ...flex].sort((a, b) => a.time.localeCompare(b.time));
  const doneCount = s.habits.filter((h) => isDone(s, h.id, date)).length;
  const name = s.profile.name ? `, ${s.profile.name}` : '';
  const p = s.promises.at(-1);
  const plans: Plan[] = [];
  const add = (x: Omit<Plan, 'key'> & { id?: string }) => plans.push({ ...x, key: `${x.kind}:${x.id ?? ''}:${date}` });

  // Morning: your first mission, or a gentle comeback after a missed day.
  const missed = isToday ? missedRun(s) : 0;
  if (missed >= 1 && open.length) {
    const easiest = [...open].sort((a, b) => ({ easy: 0, medium: 1, hard: 2 })[a.difficulty] - ({ easy: 0, medium: 1, hard: 2 })[b.difficulty])[0];
    add({ kind: 'comeback', cat: 'motivation', priority: 0, at: at(date, n.morning), href: `/habit/${easiest.id}`, title: 'One missed day doesn’t erase your progress', body: `Start again small: ${easiest.title}${easiest.minutes ? `, about ${easiest.minutes} minutes` : ''}.` });
  } else if (open.length) {
    const first = open[0];
    const k = streakOf(first, s, date).count;
    add({ kind: 'morning', cat: 'motivation', priority: 0, at: at(date, n.morning), href: '/', title: `Good morning${name}`, body: `${open.length} mission${open.length > 1 ? 's' : ''} today. First up: ${first.title}${k > 1 ? ` (${k}-day streak)` : ''}.` });
  }

  // Habit reminders: at your set time, or (smart) shortly before when you usually do it.
  for (const h of fixed) {
    const r = h.remind ?? { before: 10, overdue: true };
    if (r.before === null) continue;
    const learned = n.smart ? typicalTime(h, s) : null;
    const when = learned ? at(date, learned, -10) : at(date, h.time, -r.before);
    const k = streakOf(h, s, date).count;
    const nm = nextMs(k);
    add({ kind: 'habit', id: h.id, cat: 'tasks', priority: 2, at: when, href: `/habit/${h.id}`, title: h.title, body: k > 0 ? `${k}-day streak${nm ? ` · ${nm - k} to the ${nm}-day milestone` : ''}. Tap to check it off.` : 'Scheduled for today. Tap to check it off.' });
  }

  // Midday "still waiting" (full frequency, skipped if you usually finish early).
  if (open.length >= 2 && !finishesEarly(s)) {
    add({ kind: 'tasks', cat: 'tasks', priority: 4, at: at(date, n.tasks), href: '/', title: `${open.length} missions still waiting`, body: `Ten minutes is enough to start. ${open[0].title} is a good first one.` });
  }

  // Last call for streaks: the longest open streak, before your cut-off.
  const streaky = fixed.map((h) => ({ h, k: streakOf(h, s, date).count })).filter((x) => x.k >= 2).sort((a, b) => b.k - a.k);
  if (streaky.length) {
    const { h, k } = streaky[0];
    const nm = nextMs(k);
    add({ kind: 'cutoff', cat: 'streaks', priority: 1, at: at(date, n.cutoff), href: `/habit/${h.id}`, title: `${h.title}: ${k}-day streak`, body: `Complete it today to keep building.${nm ? ` ${nm - k} days to the ${nm}-day milestone.` : ''}${streaky.length > 1 ? ` ${streaky.length - 1} other streak${streaky.length > 2 ? 's' : ''} open too.` : ''}` });
  }

  // Evening check-in.
  if (!s.daily[date]?.evening && (doneCount > 0 || open.length > 0)) {
    add({ kind: 'evening', cat: 'motivation', priority: 3, at: at(date, n.evening), href: '/daily-checkin?when=evening', title: 'Evening check-in', body: `${doneCount} done${open.length ? `, ${open.length} left` : ''}. Record today and set up tomorrow.` });
  }

  // The promise to your future self, in your own words (rotates; never the same line twice in a row).
  if (p && n.commitment !== 'off' && (n.commitment === 'daily' || [1, 3, 5].includes(weekday(date)))) {
    const day = Math.max(1, Math.round((fromKey(date).getTime() - fromKey(p.startDate).getTime()) / 86_400_000) + 1);
    const lines = [
      p.vision && { title: 'Your promise', body: `You said you want to become: “${p.vision.slice(0, 90)}”. What’s one thing today that moves you there?` },
      p.reasons && { title: 'Remember why you started', body: p.reasons.slice(0, 120) },
      p.commitments[day % Math.max(1, p.commitments.length)] && { title: `Day ${day} of ${p.days}`, body: `Today’s commitment: ${p.commitments[day % p.commitments.length]}. You don’t need a perfect day, just one step.` },
      p.message && { title: 'A note from you', body: `“${p.message.slice(0, 110)}”` },
    ].filter(Boolean) as { title: string; body: string }[];
    if (lines.length) add({ kind: 'commitment', cat: 'motivation', priority: 2, at: at(date, n.commitmentTime), href: '/promise', ...lines[day % lines.length] });
  }

  // Sunday evening: weekly report, with real numbers.
  if (weekday(date) === 0 && !s.reviews.some((r) => r.week === weekStart(date))) {
    const rate = (w: string) => {
      let pl = 0; let dn = 0;
      for (let i = 0; i < 7; i++) { const st = dayStats(s, addDays(w, i)); pl += st.planned; dn += Math.min(st.done, st.planned); }
      return pl ? Math.round((dn / pl) * 100) : null;
    };
    const a = rate(weekStart(date));
    const b = rate(addDays(weekStart(date), -7));
    if (a !== null) add({ kind: 'weekly', cat: 'progress', priority: 3, at: at(date, '18:00'), href: `/review?week=${weekStart(date)}`, title: 'Your weekly review is ready', body: b !== null && a !== b ? `${a}% of scheduled habits this week, ${a > b ? 'up' : 'down'} from ${b}% last week.` : `You completed ${a}% of your scheduled habits this week.` });
  }

  // Keep only what the user wants, by frequency, capped per day by priority.
  const allowed = KINDS_BY_FREQ[n.frequency] as readonly string[];
  return plans
    .filter((x) => allowed.includes(x.kind) && n.cats[x.cat] !== false)
    .sort((a, b) => a.priority - b.priority)
    .slice(0, CAP[n.frequency])
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Whether a planned reminder may actually be delivered at its time. */
function deliverable(s: S, x: Plan) {
  if (s.notif.pausedUntil && x.at.getTime() < s.notif.pausedUntil) return false;
  return !inQuiet(x.at, s.prefs.quietStart, s.prefs.quietEnd);
}

// ---- Push scheduling ----------------------------------------------------------------------
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';
export async function permissionState(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}
export async function askPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) { Linking.openSettings(); return false; }
  return (await Notifications.requestPermissionsAsync()).granted;
}

// AndroidImportance values (DEFAULT = 5, LOW = 4); referenced by number to keep the import plain.
const IMPORTANCE_DEFAULT = 5;
const IMPORTANCE_LOW = 4;
let channelsReady = false;
let categoriesReady = false;
async function ensureChannels() {
  if (!categoriesReady) {
    // Craving support carries an "I'm having an urge" button that opens the urge tool.
    await Notifications.setNotificationCategoryAsync('quit-craving', [{ identifier: 'urge', buttonTitle: 'I’m having an urge', options: { opensAppToForeground: true } }]).catch(() => {});
    categoriesReady = true;
  }
  if (Platform.OS !== 'android' || channelsReady) return;
  await Notifications.setNotificationChannelAsync('reminders', { name: 'Reminders', importance: IMPORTANCE_DEFAULT });
  await Notifications.setNotificationChannelAsync('progress', { name: 'Progress & milestones', importance: IMPORTANCE_DEFAULT });
  await Notifications.setNotificationChannelAsync('community', { name: 'Community', importance: IMPORTANCE_LOW });
  channelsReady = true;
}
const channelOf = (c: NotiCat) => (c === 'community' || c === 'rankings' ? 'community' : c === 'progress' ? 'progress' : 'reminders');

let pending: Promise<void> | null = null;
/** Rebuild all scheduled reminders for today and tomorrow. Safe to call often (serialised). */
export function scheduleAll(s: S = useApp.getState()) {
  if (Platform.OS === 'web') return Promise.resolve();
  const run = async () => {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return; // revoked permissions simply mean nothing is scheduled
    await ensureChannels();
    await Notifications.cancelAllScheduledNotificationsAsync();
    const now = Date.now();
    const plans = [...planReminders(s, dateKey()), ...planReminders(s, addDays(dateKey(), 1))].filter((x) => x.at.getTime() > now && deliverable(s, x));
    for (const x of plans) {
      await Notifications.scheduleNotificationAsync({
        identifier: x.key,
        content: { title: x.title, body: x.body, data: { href: x.href, key: x.key, cat: x.cat } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: x.at, channelId: channelOf(x.cat) },
      });
    }
    // Quit Counter: milestones are scheduled from the saved start time, so they arrive with the app
    // closed; each has a stable id (quit-ms:<timer>:<hours>) and is only planned while not yet reached.
    for (const q of planQuitNotifications(useApp.getState().quit, now)) {
      const cat: NotiCat = q.kind === 'milestone' ? 'streaks' : 'motivation';
      await Notifications.scheduleNotificationAsync({
        identifier: q.key,
        content: { title: q.title, body: q.body, data: { href: q.href, key: q.key, cat }, ...(q.craving ? { categoryIdentifier: 'quit-craving' } : {}) },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(q.at), channelId: q.kind === 'milestone' ? 'progress' : 'reminders' },
      });
    }
  };
  pending = (pending ?? Promise.resolve()).then(run).catch(() => {});
  return pending;
}

/** A test notification in a few seconds, so people can see what reminders look like. */
export async function sendTest() {
  if (!(await askPermission())) return false;
  await ensureChannels();
  await Notifications.scheduleNotificationAsync({ content: { title: 'Notifications are on', body: 'This is what your reminders will look like.', data: { href: '/notifications' } }, trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: 'reminders' } });
  return true;
}

// ---- Inbox sync -------------------------------------------------------------------------
// Only features Premium really includes (src/data/premium.ts). Opt-in, at most one every two weeks.
const PROMOS = [
  { id: 'insights2', title: 'Premium Insights', body: 'See your strongest and weakest weekday and which habit is slipping, from your own record.' },
  { id: 'sovereign', title: 'The Sovereign collection', body: 'Six Premium items for your character: auras, a backdrop, a frame, a title and a motion.' },
  { id: 'limits', title: 'No limit on habits', body: 'Free has 5 active habits and 3 goals. Premium removes both limits.' },
];

/** On app open: record passed reminders and computed updates in the notification centre. */
export function syncInbox(s: S = useApp.getState()) {
  const now = Date.now();
  const today = dateKey();
  // Quit milestones reached while the app was closed: recorded once, into this inbox.
  s.checkQuitMilestones(now);
  // Reminders that were due today and are still relevant right now.
  for (const x of planReminders(s, today)) {
    if (x.at.getTime() <= now && deliverable(s, x)) s.notify({ key: x.key, cat: x.cat, title: x.title, body: x.body, href: x.href, at: x.at.getTime() });
  }
  // Monday: last week's consistency vs the week before, from real records.
  const lastWeek = addDays(weekStart(today), -7);
  const rate = (w: string) => {
    let pl = 0; let dn = 0;
    for (let i = 0; i < 7; i++) { const st = dayStats(s, addDays(w, i)); pl += st.planned; dn += Math.min(st.done, st.planned); }
    return pl ? Math.round((dn / pl) * 100) : null;
  };
  const a = rate(lastWeek);
  const b = rate(addDays(lastWeek, -7));
  if (a !== null && b !== null && a > b) s.notify({ key: `improved:${lastWeek}`, cat: 'progress', title: 'Your consistency improved', body: `You completed ${a}% of your scheduled habits last week, up from ${b}% the week before.`, href: '/stats' });
  // Close to a level.
  const lv = levelFromXp(totalXp(s));
  if (lv.toNext <= 40) s.notify({ key: `levelclose:${lv.level}`, cat: 'progress', title: `${lv.toNext} XP to level ${lv.level + 1}`, body: 'One more habit could do it.', href: '/character' });
  // Premium: in the inbox only, at most once every two weeks, never for subscribers, only if opted in.
  if (s.notif.cats.premium && !s.profile.premium && (!s.notifMeta.lastPromo || now - s.notifMeta.lastPromo > 14 * 86_400_000)) {
    const promo = PROMOS.find((x) => !s.notifMeta.seen.includes(`promo:${x.id}`));
    if (promo) {
      s.notify({ key: `promo:${promo.id}`, cat: 'premium', title: promo.title, body: promo.body, href: '/premium' });
      s.setNotifMeta({ lastPromo: now, seen: [...s.notifMeta.seen, `promo:${promo.id}`] });
    }
  }
}

/** Friend requests, messages, friends' milestones, leaderboard and league changes. Online only. */
export async function syncCommunity(me: string, s: S = useApp.getState()) {
  if (!online()) return;
  syncQuietHours(me, s);
  const c = s.notif.community;
  const tasks: Promise<void>[] = [];
  // Server notifications (mentions, replies, invites, ranking alerts…) land in the same centre.
  if (s.notif.cats.community || s.notif.cats.rankings) tasks.push(fetchNotes(50).then(async (notes) => {
    const fresh = notes.filter((n) => !n.read_at);
    for (const n of fresh) {
      const ranking = n.kind === 'rank_up' || n.kind === 'rank_passed';
      if (ranking ? !s.notif.cats.rankings : !s.notif.cats.community) continue;
      const t = noteText(n);
      s.notify({ key: `note:${n.id}`, cat: ranking ? 'rankings' : 'community', title: t.title, body: '', href: t.href, at: new Date(n.created_at).getTime() });
    }
    if (fresh.length) await markNotesRead(fresh.map((n) => n.id));
  }));
  if (s.notif.cats.community && c.friends) tasks.push(fetchFriends().then((fs) => {
    for (const f of fs.filter((x) => x.status === 'pending' && x.incoming)) s.notify({ key: `fr:${f.id}`, cat: 'community', title: 'New friend request', body: `${f.name} wants to connect.`, href: '/friends' });
  }));
  // Chats are end-to-end encrypted: the notification names the chat but never shows message text.
  if (s.notif.cats.community && c.messages) tasks.push(fetchInbox(me).then((rows) => {
    for (const r of rows.filter((x) => x.unread > 0 && !x.muted)) s.notify({ key: `dm:${r.conversation_id}`, cat: 'community', group: true, title: r.is_group ? r.name ?? 'Group' : r.other_name ?? 'New message', body: `${r.unread} new message${r.unread > 1 ? 's' : ''}`, href: `/dm/${r.conversation_id}` });
  }));
  if (s.notif.cats.community && c.milestones) tasks.push(fetchFeed('all', null, 30).then((feed) => {
    const since = Date.now() - 2 * 86_400_000;
    for (const a of feed.filter((x) => x.user_id !== me && new Date(x.created_at).getTime() > since && ['streak', 'level', 'rank', 'achievement', 'boss'].includes(x.kind))) {
      s.notify({ key: `feed:${a.id}`, cat: 'community', title: `${a.name}: ${a.body.slice(0, 60)}`, body: 'Send them some encouragement.', href: '/community', at: new Date(a.created_at).getTime() });
    }
  }));
  if (s.notif.cats.community && c.challenges) tasks.push(fetchEvents().then(({ events }) => {
    // Only challenges starting soon or that just started, so a new account isn't flooded with every past one.
    const today = dateKey();
    for (const e of events.filter((x) => x.starts >= addDays(today, -2) && x.starts <= addDays(today, 3))) s.notify({ key: `event:${e.id}`, cat: 'community', title: `New challenge: ${e.title}`, body: e.description.slice(0, 100), href: `/event/${e.id}` });
  }));
  // Your own challenges: starting tomorrow, ending soon, and a gentle evening reminder if today is still open.
  if (s.notif.cats.community && c.challenges) tasks.push(challengeHistory().then(async (mine) => {
    const today = dateKey(); const tomorrow = addDays(today, 1);
    const now = new Date();
    const quiet = inQuiet(now, s.prefs.quietStart, s.prefs.quietEnd);
    for (const h of mine.filter((x) => x.state === 'upcoming' && x.starts === tomorrow)) {
      s.notify({ key: `ch-start:${h.id}`, cat: 'community', title: `${h.title} starts tomorrow`, body: 'Your group starts together. Day one is the easiest one to win.', href: `/event/${h.id}` });
    }
    const active = mine.filter((x) => x.state === 'active');
    for (const h of active.filter((x) => x.ends <= addDays(today, 2) && x.done < x.required)) {
      s.notify({ key: `ch-end:${h.id}`, cat: 'community', title: `${h.title} ends soon`, body: `You’re at ${h.done} of ${h.required}. Every completion still counts.`, href: `/event/${h.id}` });
    }
    if (quiet || now.getHours() < 18) return;
    for (const h of active.slice(0, 5)) {
      const m = await challengeMe(h.id).catch(() => null);
      if (m && !m.today_done && m.today_status !== 'pending') {
        s.notify({ key: `ch-today:${h.id}:${today}`, cat: 'community', title: `${h.title}: today is still open`, body: 'If you have a few minutes, today can still count. If not, tomorrow is fine.', href: `/event/${h.id}` });
      }
    }
  }));
  if (s.notif.cats.rankings) tasks.push(fetchMyPlace('league', 'week').then((p) => {
    if (!p) return;
    const prev = useApp.getState().notifMeta.lastPlace;
    if (prev && p.place < prev) s.notify({ key: `place:${weekStart(dateKey())}:${p.place}`, cat: 'rankings', title: `You moved up ${prev - p.place} place${prev - p.place > 1 ? 's' : ''}`, body: `You’re #${p.place} of ${p.players} in your league this week.`, href: '/leaderboard' });
    useApp.getState().setNotifMeta({ lastPlace: p.place });
  }));
  if (s.notif.cats.rankings) tasks.push(fetchMyLeague(me).then((l) => {
    const prev = useApp.getState().notifMeta.lastLeague;
    if (l && prev && l !== prev) s.notify({ key: `league:${l}:${dateKey()}`, cat: 'rankings', title: `League: ${leagueById(l).name}`, body: `You moved from ${leagueById(prev).name} to ${leagueById(l).name}.`, href: '/leagues' });
    if (l) useApp.getState().setNotifMeta({ lastLeague: l });
  }));
  await Promise.allSettled(tasks);
}

/** The server holds back pushes during your quiet hours, so it needs them (and your time zone). */
let sentQuiet = '';
function syncQuietHours(me: string, s: S) {
  let tz = 'UTC';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { /* keep UTC */ }
  const key = `${me}|${s.prefs.quietStart}|${s.prefs.quietEnd}|${tz}`;
  if (key === sentQuiet) return;
  sentQuiet = key;
  saveMyProfile(me, { quiet_start: s.prefs.quietStart, quiet_end: s.prefs.quietEnd, time_zone: tz }).catch(() => { sentQuiet = ''; });
}

// Quit timers change outside the layout's scheduling triggers: reschedule when they do.
let quitTimer: ReturnType<typeof setTimeout> | null = null;
useApp.subscribe((st, prev) => {
  if (st.quit === prev.quit) return;
  if (quitTimer) clearTimeout(quitTimer);
  quitTimer = setTimeout(() => { scheduleAll(useApp.getState()); }, 1500);
});

// ---- Tapping a notification ----------------------------------------------------------------
function open(data: unknown) {
  const d = (data ?? {}) as { href?: string; key?: string; cat?: NotiCat };
  const st = useApp.getState();
  const item = d.key ? st.inbox.find((x) => x.key === d.key) : undefined;
  if (item) st.markRead(item.id);
  if (d.href) router.push(d.href as never);
  else openFromPush(data as Record<string, unknown>); // pushes sent by the server (src/lib/push.ts)
}

/** Wire notification taps (warm and cold start) and foreground deliveries into the app. */
export function useNotificationRouting() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const tapSub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
    const recvSub = Notifications.addNotificationReceivedListener((n) => {
      const d = (n.request.content.data ?? {}) as { href?: string; key?: string; cat?: NotiCat };
      if (d.key && d.cat) useApp.getState().notify({ key: d.key, cat: d.cat, title: n.request.content.title ?? '', body: n.request.content.body ?? '', href: d.href ?? '/' });
    });
    Notifications.getLastNotificationResponseAsync().then((r) => { if (r) open(r.notification.request.content.data); }).catch(() => {});
    return () => { tapSub.remove(); recvSub.remove(); };
  }, []);
}
