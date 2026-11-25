import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { PushSettings } from '@/components/push-settings';
import { useAuth } from '@/lib/session';
import { Button, Card, Chip, Row, Screen, SectionHeader, tap, Toggle, TopBar, Txt } from '@/components/ui';
import { dateKey } from '@/lib/dates';
import { isArchived, isFlexible } from '@/lib/habits';
import { askPermission, CAT_LABEL, inQuiet, permissionState, planReminders, sendTest, typicalTime, type PermissionState } from '@/lib/notify';
import { useApp, type NotiCat, type NotifSettings } from '@/store/app';
import { colors, radius } from '@/theme';

const CAT_SUB: Record<NotiCat, string> = {
  tasks: 'Habit reminders and missions still waiting',
  streaks: 'A last call before your cut-off when a streak is open',
  motivation: 'Morning plan, evening check-in, comeback and promise reminders',
  progress: 'Milestones, records, level-ups and your weekly report',
  community: 'Messages, friend requests and friends’ milestones',
  rankings: 'Leaderboard moves, promotions and league changes',
  premium: 'New Premium features. In the app only, at most every two weeks',
};
const FREQ: { id: NotifSettings['frequency']; label: string; sub: string }[] = [
  { id: 'light', label: 'Light', sub: 'Morning plan, streak last call and your promise. Up to 3 a day.' },
  { id: 'balanced', label: 'Balanced', sub: 'Adds habit reminders, evening check-in and weekly report. Up to 6.' },
  { id: 'full', label: 'Full', sub: 'Adds a midday nudge when missions are waiting. Up to 9.' },
];
const shift = (hhmm: string, m: number) => {
  const [h, mm] = hhmm.split(':').map(Number);
  const t = (h * 60 + mm + m + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

function TimeRow({ label, sub, value, onChange }: { label: string; sub?: string; value: string; onChange: (v: string) => void }) {
  const btn = { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Row between style={{ paddingVertical: 8 }}>
      <View style={{ flex: 1, paddingRight: 8 }}>
        <Txt v="bodyMStrong">{label}</Txt>
        {sub && <Txt v="bodyS" color={colors.textTertiary}>{sub}</Txt>}
      </View>
      <Pressable accessibilityLabel={`${label} 15 minutes earlier`} onPress={() => { tap(); onChange(shift(value, -15)); }} style={btn}><Txt v="bodyMStrong">−</Txt></Pressable>
      <Txt v="hudM" style={{ width: 62, textAlign: 'center' }}>{value}</Txt>
      <Pressable accessibilityLabel={`${label} 15 minutes later`} onPress={() => { tap(); onChange(shift(value, 15)); }} style={btn}><Txt v="bodyMStrong">+</Txt></Pressable>
    </Row>
  );
}

function ToggleRow({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row between style={{ paddingVertical: 8 }}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Txt v="bodyMStrong">{label}</Txt>
        {sub && <Txt v="bodyS" color={colors.textTertiary}>{sub}</Txt>}
      </View>
      <Toggle label={label} value={value} onChange={onChange} />
    </Row>
  );
}

/** Notification settings: what you get, when, and how often. Everything is saved instantly. */
export default function NotificationSettings() {
  const auth = useAuth();
  const s = useApp();
  const n = s.notif;
  const [perm, setPerm] = useState<PermissionState>('undetermined');
  const [tested, setTested] = useState(false);
  const [now] = useState(() => Date.now());
  useEffect(() => { permissionState().then(setPerm); }, []);
  const paused = !!n.pausedUntil && n.pausedUntil > now;
  const pause = (ms: number | 'today') => {
    const until = ms === 'today' ? (() => { const d = new Date(); d.setHours(23, 59, 0, 0); return d.getTime(); })() : Date.now() + ms;
    s.setNotif({ pausedUntil: until });
  };
  const habits = s.habits.filter((h) => !isArchived(h) && !isFlexible(h));
  const upcoming = planReminders(s, dateKey()).filter((x) => x.at.getTime() > now);

  return (
    <Screen>
      <TopBar title="Notification settings" />

      {/* Permission */}
      <Card>
        <Row gap={10}><Icon name="bell" size={18} color={colors.textPrimary} /><Txt v="headingS" style={{ flex: 1 }}>{perm === 'granted' ? 'Notifications are on' : perm === 'unsupported' ? 'Phone notifications' : 'Turn on notifications'}</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>
          {perm === 'granted' ? 'Reminders are scheduled on this phone from your own habits and times. You can turn them off here or in your phone’s settings at any time.'
            : perm === 'denied' ? 'Notifications are turned off for this app in your phone’s settings. The app works fine without them; your notification centre still updates.'
              : perm === 'unsupported' ? 'Push reminders work in the iPhone and Android app. Here you’ll still see everything in the notification centre.'
                : 'We only use them for your own reminders, streaks and messages. No spam, nothing sent during quiet hours, and you control every type below.'}
        </Txt>
        {perm === 'undetermined' && <Button label="Allow notifications" onPress={async () => { await askPermission(); setPerm(await permissionState()); }} />}
        {perm === 'denied' && <Button label="Open phone settings" kind="secondary" onPress={() => Linking.openSettings()} />}
        {perm === 'granted' && <Button label={tested ? 'Test sent — check in a few seconds' : 'Send a test notification'} kind="secondary" disabled={tested} onPress={async () => setTested(await sendTest())} />}
      </Card>

      {/* Pause */}
      <SectionHeader title="Pause" />
      {paused ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="pause" size={16} color={colors.textSecondary} />
          <Txt v="bodyM" style={{ flex: 1 }}>Paused until {new Date(n.pausedUntil!).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</Txt>
          <Pressable onPress={() => { tap(); s.setNotif({ pausedUntil: null }); }}><Txt v="bodyMStrong">Resume</Txt></Pressable>
        </Card>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="1 hour" onPress={() => pause(3_600_000)} />
          <Chip label="Rest of today" onPress={() => pause('today')} />
          <Chip label="3 days" onPress={() => pause(3 * 86_400_000)} />
          <Chip label="1 week" onPress={() => pause(7 * 86_400_000)} />
        </View>
      )}

      {/* Frequency */}
      <SectionHeader title="How often" />
      <View style={{ gap: 8 }}>
        {FREQ.map((f) => (
          <Pressable key={f.id} accessibilityRole="radio" accessibilityState={{ selected: n.frequency === f.id }} onPress={() => { tap(); s.setNotif({ frequency: f.id }); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: n.frequency === f.id ? colors.textPrimary : colors.glassBorder }}>
            <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.textPrimary, alignItems: 'center', justifyContent: 'center' }}>
              {n.frequency === f.id && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.textPrimary }} />}
            </View>
            <View style={{ flex: 1 }}><Txt v="bodyMStrong">{f.label}</Txt><Txt v="bodyS" color={colors.textTertiary}>{f.sub}</Txt></View>
          </Pressable>
        ))}
      </View>

      {/* Times */}
      <SectionHeader title="Times" />
      <Card style={{ gap: 0 }}>
        <TimeRow label="Morning plan" value={n.morning} onChange={(v) => s.setNotif({ morning: v })} />
        {n.frequency === 'full' && <TimeRow label="Missions waiting" value={n.tasks} onChange={(v) => s.setNotif({ tasks: v })} />}
        <TimeRow label="Evening check-in" value={n.evening} onChange={(v) => s.setNotif({ evening: v })} />
        <TimeRow label="Streak last call" sub="Your day-end cut-off" value={n.cutoff} onChange={(v) => s.setNotif({ cutoff: v })} />
        <TimeRow label="Quiet from" value={s.prefs.quietStart} onChange={(v) => s.setPrefs({ quietStart: v })} />
        <TimeRow label="Quiet until" value={s.prefs.quietEnd} onChange={(v) => s.setPrefs({ quietEnd: v })} />
        <Txt v="caption" color={colors.textTertiary}>Times follow your phone’s time zone, including daylight saving changes. Nothing is sent during quiet hours.</Txt>
      </Card>

      {/* Promise */}
      <SectionHeader title="Your promise" />
      <Card>
        <Txt v="bodyS" color={colors.textSecondary}>{s.promises.length ? 'Short reminders written from your own promise — your vision, your reasons, your commitments.' : 'Make a promise to your future self and we’ll remind you of it in your own words.'}</Txt>
        <Row gap={8}>
          {(['off', 'sometimes', 'daily'] as const).map((c) => <Chip key={c} label={c === 'off' ? 'Off' : c === 'sometimes' ? 'Mon, Wed, Fri' : 'Daily'} selected={n.commitment === c} onPress={() => s.setNotif({ commitment: c })} />)}
        </Row>
        {n.commitment !== 'off' && <TimeRow label="At" value={n.commitmentTime} onChange={(v) => s.setNotif({ commitmentTime: v })} />}
        {s.promises.length ? <Pressable onPress={() => router.push('/promise')}><Txt v="bodyS">Reread my promise →</Txt></Pressable> : <Button label="Make my promise" kind="secondary" onPress={() => router.push('/promise')} />}
      </Card>

      {/* Categories */}
      <SectionHeader title="What you get" />
      <Card style={{ gap: 0 }}>
        {(Object.keys(CAT_SUB) as NotiCat[]).map((c) => (
          <View key={c}>
            <ToggleRow label={CAT_LABEL[c]} sub={CAT_SUB[c]} value={n.cats[c]} onChange={(v) => s.setNotif({ cats: { ...n.cats, [c]: v } })} />
            {c === 'community' && n.cats.community && (
              <View style={{ paddingLeft: 14, borderLeftWidth: 1, borderColor: colors.borderSubtle, marginBottom: 6 }}>
                {([['messages', 'Direct and group messages'], ['friends', 'Friend requests'], ['milestones', 'Friends’ milestones'], ['guild', 'Guild activity'], ['challenges', 'New community challenges']] as const).map(([k, l]) => (
                  <ToggleRow key={k} label={l} value={n.community[k]} onChange={(v) => s.setNotif({ community: { ...n.community, [k]: v } })} />
                ))}
              </View>
            )}
          </View>
        ))}
      </Card>

      {auth.userId && <PushSettings me={auth.userId} />}

      <Card onPress={() => router.push('/break/quit/settings' as never)}>
        <Row gap={10}>
          <Icon name="clock" size={16} color={colors.textSecondary} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="bodyMStrong">Quit Counter reminders</Txt>
            <Txt v="bodyS" color={colors.textTertiary}>Milestones, craving support, private wording, quiet hours</Txt>
          </View>
          <Icon name="chevR" size={16} color={colors.textTertiary} />
        </Row>
      </Card>

      {/* Smart timing */}
      <SectionHeader title="Smart timing" />
      <Card style={{ gap: 6 }}>
        <ToggleRow label="Learn from my habits" sub="Remind me shortly before I usually do each habit, skip nudges I don’t need, and cap how many I get." value={n.smart} onChange={(v) => s.setNotif({ smart: v })} />
        {n.smart && habits.map((h) => {
          const t = typicalTime(h, s);
          return t ? <Txt key={h.id} v="bodyS" color={colors.textSecondary}>{h.title}: you usually finish around {t}, so the reminder comes about 10 minutes before.</Txt> : null;
        })}
        {n.smart && habits.every((h) => !typicalTime(h, s)) && <Txt v="bodyS" color={colors.textTertiary}>After a few check-ins per habit, reminder times adjust to when you actually do them.</Txt>}
      </Card>

      {/* Per habit */}
      <SectionHeader title="Habit reminders" />
      <Card style={{ gap: 0 }}>
        {habits.length === 0 && <Txt v="bodyS" color={colors.textTertiary}>No scheduled habits yet.</Txt>}
        {habits.map((h) => {
          const on = (h.remind?.before ?? 10) !== null;
          return (
            <Row key={h.id} between style={{ paddingVertical: 8 }}>
              <Pressable style={{ flex: 1, paddingRight: 12 }} onPress={() => router.push(`/habit/new?id=${h.id}` as never)}>
                <Txt v="bodyMStrong">{h.title}</Txt>
                <Txt v="bodyS" color={colors.textTertiary}>{on ? `${h.time}${h.remind?.before ? `, ${h.remind.before} min before` : ''}` : 'Off'} · only on scheduled days</Txt>
              </Pressable>
              <Toggle label={`Reminder for ${h.title}`} value={on} onChange={(v) => s.updateHabit(h.id, { remind: { before: v ? 10 : null, overdue: v } })} />
            </Row>
          );
        })}
      </Card>

      {/* What's coming today */}
      <SectionHeader title="Still to come today" />
      <Card style={{ gap: 8 }}>
        {upcoming.length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>Nothing else today.</Txt> : upcoming.map((x) => {
          const quiet = inQuiet(x.at, s.prefs.quietStart, s.prefs.quietEnd) || (paused && x.at.getTime() < n.pausedUntil!);
          return (
            <Row key={x.key} gap={12} style={{ alignItems: 'flex-start' }}>
              <Txt v="bodyMStrong" color={quiet ? colors.textTertiary : colors.textPrimary} style={{ width: 46 }}>{x.at.toTimeString().slice(0, 5)}</Txt>
              <View style={{ flex: 1 }}>
                <Txt v="bodyM" color={quiet ? colors.textTertiary : colors.textPrimary}>{x.title}</Txt>
                <Txt v="bodyS" color={colors.textTertiary} numberOfLines={2}>{quiet ? 'Held back (quiet hours or paused)' : x.body}</Txt>
              </View>
            </Row>
          );
        })}
        {Platform.OS === 'web' && <Txt v="caption" color={colors.textTertiary}>Preview only on web. On a phone these are delivered as notifications.</Txt>}
      </Card>
    </Screen>
  );
}
