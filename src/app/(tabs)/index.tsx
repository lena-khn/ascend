import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { MissionCard } from '@/components/mission';
import { CountUp, ProgressBar, RankBadge } from '@/components/rpg';
import { Card, Emblem, IconButton, IconTile, Orb, Row, Screen, SectionHeader, tap, Txt } from '@/components/ui';
import { ACHIEVEMENTS, LEADERS, SAMPLE_MESSAGES, WEEKLY_CHALLENGE } from '@/data/content';
import { quoteFor } from '@/data/reset';
import { missedRun, NEXT_LEVEL, suggestions, todaysMissions } from '@/lib/adapt';
import { dateKey, daysBetween, greeting, lastDays, prettyDate } from '@/lib/dates';
import { DAILY_XP_CAP, levelFromXp, rankFromXp } from '@/lib/xp';
import { consistency, dayStats, isDone, isScheduled, recoverableDay, streak, totalXp, useApp, xpOn } from '@/store/app';
import { colors, glow, radius } from '@/theme';

const QUICK: { icon: IconName; label: string; href: string }[] = [
  { icon: 'dumbbell', label: 'Workout', href: '/workout' },
  { icon: 'clock', label: 'Focus', href: '/timer?mode=focus' },
  { icon: 'target', label: 'Add goal', href: '/goal/new' },
  { icon: 'plus', label: 'Add task', href: '/quick-add?type=task' },
  { icon: 'flame', label: 'Challenge', href: '/challenges' },
  { icon: 'message', label: 'Check in', href: '/check-in' },
];

export default function Home() {
  const s = useApp();
  const insets = useSafeAreaInsets();
  const today = dateKey();
  const total = totalXp(s);
  const lv = levelFromXp(total);
  const rk = rankFromXp(total, Object.keys(s.achievements).length, s.bestStreak);
  const plan = useMemo(() => (s.paused.includes(today) ? { main: [], more: [], comeback: null } : todaysMissions(s)), [s, today]);
  const missions = plan.main;
  const next = missions.find((h) => !isDone(s, h.id, today));
  const [showMore, setShowMore] = useState(false);
  const [arranging, setArranging] = useState(false);
  const tips = useMemo(() => suggestions(s), [s]);
  const recentAch = ACHIEVEMENTS.filter((a) => s.achievements[a.id]).sort((a, b) => s.achievements[b.id] - s.achievements[a.id]).slice(0, 3);

  // Comeback Mode switches on by itself after 3+ missed days, and off after three days back.
  const run = useMemo(() => missedRun(s), [s]);
  const { comebackStart, startComeback, endComeback } = s;
  useEffect(() => {
    if (!comebackStart && run >= 3) startComeback(today);
    if (comebackStart && daysBetween(comebackStart, today) >= 3) endComeback();
  }, [run, comebackStart, today, startComeback, endComeback]);
  const st = dayStats(s, today);
  const tasks = s.tasks.filter((t) => t.date === today);
  const focusMin = s.focus.filter((f) => f.date === today).reduce((a, f) => a + f.minutes, 0);
  const trainedToday = s.workouts.some((w) => w.date === today);
  const missed = recoverableDay(s);
  const weekWorkouts = s.workouts.filter((w) => lastDays(7).includes(w.date)).length;
  const myWeek = s.xp.filter((e) => lastDays(7).includes(e.date)).reduce((a, e) => a + e.amount, 0);
  const position = LEADERS.filter((l) => Math.round(l.xp * 0.25) > myWeek).length + 1;
  const evening = new Date().getHours() >= 18;
  const home = s.prefs.home;

  return (
    <View style={{ flex: 1 }}>
      <Screen tabs>
        {/* ---- Hero header -------------------------------------------------------- */}
        <View style={{ marginHorizontal: -20, marginTop: -insets.top - 8, height: 330 + insets.top }}>
          <Orb size={520} color={colors.accent} opacity={0.35} style={{ right: -200, top: -120 }} />
          <View style={{ position: 'absolute', right: 20, top: insets.top + 70, opacity: 0.18 }}><Emblem size={150} /></View>
          <LinearGradient colors={['rgba(5,5,5,0.2)', 'rgba(5,5,5,0.6)', colors.bgBase]} locations={[0, 0.55, 1]} style={{ position: 'absolute', inset: 0 }} />
          <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: 20, justifyContent: 'space-between', paddingBottom: 8 }}>
            <Row between>
              <View style={{ gap: 2 }}>
                <Txt v="bodyS" color={colors.textSecondary}>{prettyDate(today)}</Txt>
                <Txt v="headingL">{greeting()}, {s.profile.name || 'friend'}</Txt>
              </View>
              <Row gap={8}>
                <IconButton icon="bell" label="Notifications" onPress={() => router.push('/notifications')} />
                <IconButton icon="sparkles" label="Coach" onPress={() => router.push('/coach')} />
              </Row>
            </Row>
            <Pressable onPress={() => router.push('/character')} style={{ gap: 8 }} accessibilityLabel="Your level and stats">
              <Row gap={8}><RankBadge name={rk.rank.name} /><Txt v="hudS" color={colors.textSecondary}>LEVEL {lv.level}</Txt></Row>
              <Row gap={8} style={{ alignItems: 'flex-end' }}>
                <View style={[{ borderRadius: 8 }]}><CountUp value={total} v="hudXL" color={colors.textPrimary} /></View>
                <Txt v="hudM" color={colors.accentLight} style={{ marginBottom: 8 }}>XP</Txt>
              </Row>
              <ProgressBar progress={lv.progress} height={10} />
              <Row between>
                <Txt v="hudS" color={colors.textSecondary}>{lv.toNext.toLocaleString('en-US')} XP TO LEVEL {lv.level + 1}</Txt>
                <Txt v="hudS" color={colors.accentLight}>+{xpOn(s, today)} TODAY</Txt>
              </Row>
            </Pressable>
          </View>
        </View>

        {/* ---- Reset buttons -------------------------------------------------------- */}
        <Row gap={10}>
          <Pressable onPress={() => { tap(); router.push('/reset?kind=low'); }} style={{ flex: 1, height: 54, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.bgSurface, alignItems: 'center', justifyContent: 'center' }}>
            <Txt v="hudS">FEELING LOW?</Txt>
          </Pressable>
          <Pressable onPress={() => { tap(); router.push('/reset?kind=comeback'); }} style={[{ flex: 1, height: 54, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.accent, backgroundColor: '#0B1430', alignItems: 'center', justifyContent: 'center' }, glow]}>
            <Txt v="hudS">COMEBACK MODE</Txt>
          </Pressable>
        </Row>

        {missed && (
          <Card onPress={() => router.push(`/recover?date=${missed}`)}>
            <Row><IconTile icon="refresh" color={colors.accentLight} /><View style={{ flex: 1 }}><Txt v="headingS">Missed a day? Don’t miss two.</Txt><Txt v="bodyS" color={colors.textSecondary}>A 5-minute comeback mission keeps your streak.</Txt></View></Row>
          </Card>
        )}

        {/* ---- Comeback welcome (real history) ------------------------------------- */}
        {plan.comeback && (
          <Card accent={colors.accent}>
            <Txt v="hudS" color={colors.accentLight}>WELCOME BACK · DAY {plan.comeback} OF 3</Txt>
            <Txt v="headingM">Your progress is still here.</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>{total.toLocaleString('en-US')} XP, {Object.keys(s.achievements).length} achievements, best streak {s.bestStreak} days. Today is a smaller plan: just {plan.comeback} mission{plan.comeback > 1 ? 's' : ''}. We’ll build back up together.</Txt>
          </Card>
        )}

        {/* ---- Coach suggestions (accept or dismiss — never automatic) -------------- */}
        {tips.map((t) => {
          const h = s.habits.find((x) => x.id === t.habitId);
          return (
            <Card key={t.key}>
              <Row gap={8}><Icon name="sparkles" size={16} color={colors.accentLight} /><Txt v="headingS" style={{ flex: 1 }}>{t.title}</Txt></Row>
              <Txt v="bodyS" color={colors.textSecondary}>{t.body}</Txt>
              <Row gap={10}>
                <Pressable onPress={() => { tap(); if (h) s.updateHabit(h.id, t.kind === 'level-up' ? { level: NEXT_LEVEL[h.level ?? 'beginner'], useShort: false, minutes: Math.round((h.minutes ?? 10) * 1.25) } : { useShort: true }); s.dismissAdapt(t.key); }}>
                  <Txt v="hudS" color={colors.accentLight}>ACCEPT</Txt>
                </Pressable>
                <Pressable onPress={() => { tap(); s.dismissAdapt(t.key); }}><Txt v="hudS" color={colors.textTertiary}>NOT NOW</Txt></Pressable>
              </Row>
            </Card>
          );
        })}

        {/* ---- Missions ----------------------------------------------------------- */}
        {home.missions !== false && (
          <>
            <SectionHeader title="Today’s missions" action={arranging ? 'Done' : `${st.done}/${st.planned} · Arrange`} onAction={() => setArranging(!arranging)} />
            {s.paused.includes(today) ? (
              <Card><Txt v="bodyM" color={colors.textSecondary}>Paused today. Rest and recovery are part of progress.</Txt></Card>
            ) : missions.length === 0 ? (
              <Card onPress={() => router.push(s.plan ? '/your-plan' : '/about')}><Txt v="bodyM" color={colors.textSecondary}>{s.plan ? 'No missions today. Rest day, or tap to review your plan.' : 'Get a plan made for you — tap to start.'}</Txt></Card>
            ) : (
              <View style={{ gap: 8 }}>
                {missions.map((h) => <MissionCard key={h.id} habit={h} done={isDone(s, h.id, today)} at={s.completedAt[`${h.id}:${today}`]} highlight={h === next} onMove={arranging ? (dir) => s.moveHabit(h.id, dir, [...missions, ...plan.more].map((x) => x.id)) : undefined} />)}
                {plan.more.length > 0 && (
                  <>
                    <Pressable onPress={() => setShowMore(!showMore)} style={{ paddingVertical: 8 }}>
                      <Txt v="bodyMStrong" color={colors.accentLight} center>{showMore ? 'Hide extra missions' : `+ ${plan.more.length} more if you have time`}</Txt>
                    </Pressable>
                    {showMore && plan.more.map((h) => <MissionCard key={h.id} habit={h} done={false} onMove={arranging ? (dir) => s.moveHabit(h.id, dir, [...missions, ...plan.more].map((x) => x.id)) : undefined} />)}
                  </>
                )}
              </View>
            )}
          </>
        )}

        {recentAch.length > 0 && (
          <Card onPress={() => router.push('/achievements')}>
            <Row between><Txt v="hudS" color={colors.accentLight}>RECENT ACHIEVEMENTS</Txt><Icon name="chevR" size={16} color={colors.textTertiary} /></Row>
            {recentAch.map((a) => <Row key={a.id} gap={10}><Icon name="star" size={16} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>{a.name}</Txt><Txt v="bodyS" color={colors.textTertiary}>{a.detail}</Txt></Row>)}
          </Card>
        )}

        {/* ---- Daily progress ----------------------------------------------------- */}
        {home.progress !== false && (
          <Card>
            <Row between><Txt v="headingS">Today</Txt><Txt v="hudS" color={colors.textSecondary}>{xpOn(s, today)} / {DAILY_XP_CAP} XP</Txt></Row>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 }}>
              {[
                [`${st.done}/${st.planned}`, 'Missions'], [`${tasks.filter((t) => t.done).length}/${tasks.length}`, 'Tasks'], [trainedToday ? 'Done' : '—', 'Workout'],
                [`${focusMin}m`, 'Focus'], [`${streak(s)}`, 'Day streak'], [`${consistency(s)}`, 'Consistency'],
              ].map(([v, l]) => (
                <View key={l} style={{ width: '33.3%', gap: 2 }}><Txt v="hudM">{v}</Txt><Txt v="caption" color={colors.textTertiary}>{l.toUpperCase()}</Txt></View>
              ))}
            </View>
            {evening && <Txt v="bodyMStrong" color={colors.accentLight} onPress={() => router.push('/report')}>See today’s report →</Txt>}
          </Card>
        )}

        {/* ---- Transformation ------------------------------------------------------ */}
        {home.goals !== false && s.plan && (
          <>
            <SectionHeader title="Your transformation" action="Plan" onAction={() => router.push('/plan')} />
            {s.plan.sections.filter((x) => x.status === 'accepted').slice(0, 3).map((sec) => {
              const hs = s.habits.filter((h) => sec.actions.some((a) => a.id === h.mission));
              const wk = lastDays(7);
              const planned = hs.reduce((n, h) => n + wk.filter((d) => isScheduled(h, d)).length, 0);
              const done = hs.reduce((n, h) => n + wk.filter((d) => isDone(s, h.id, d)).length, 0);
              return (
                <View key={sec.id} style={{ gap: 6 }}>
                  <Row between><Txt v="bodyMStrong">{sec.title}</Txt><Txt v="hudS" color={colors.textSecondary}>{planned ? Math.round((done / planned) * 100) : 0}%</Txt></Row>
                  <ProgressBar progress={planned ? done / planned : 0} height={6} />
                </View>
              );
            })}
          </>
        )}

        {/* ---- Community ----------------------------------------------------------- */}
        {home.community !== false && (
          <>
            <SectionHeader title="Community" action="Open" onAction={() => router.push('/community')} />
            <Card onPress={() => router.push('/quests')}>
              <Row between><Txt v="hudS" color={colors.accentLight}>WEEKLY CHALLENGE</Txt><Txt v="hudS" color={colors.textSecondary}>{Math.min(weekWorkouts, WEEKLY_CHALLENGE.target)}/{WEEKLY_CHALLENGE.target}</Txt></Row>
              <Txt v="headingS">{WEEKLY_CHALLENGE.title}</Txt>
              <ProgressBar progress={weekWorkouts / WEEKLY_CHALLENGE.target} height={6} />
            </Card>
            <Card onPress={() => router.push('/leaderboard')}>
              <Row><Icon name="trophy" size={20} color={colors.accentLight} /><Txt v="bodyMStrong" style={{ flex: 1 }}>#{position} this week on the global board</Txt><Icon name="chevR" size={18} color={colors.textTertiary} /></Row>
            </Card>
            {SAMPLE_MESSAGES.slice(0, 2).map((m) => (
              <Row key={m.from} gap={10} style={{ alignItems: 'flex-start' }}>
                <Icon name="flame" size={16} color={colors.accentLight} />
                <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}><Txt v="bodyS">{m.from}</Txt> {m.text}</Txt>
              </Row>
            ))}
          </>
        )}

        {/* ---- Quick actions -------------------------------------------------------- */}
        <SectionHeader title="Quick actions" action="Customize" onAction={() => router.push('/settings')} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
          {QUICK.map((q) => (
            <Pressable key={q.label} onPress={() => { tap(); router.push(q.href as never); }} style={{ width: '31.5%', paddingVertical: 14, alignItems: 'center', gap: 8, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.bgSurface }}>
              <Icon name={q.icon} size={20} color={colors.accentLight} />
              <Txt v="caption" color={colors.textSecondary}>{q.label.toUpperCase()}</Txt>
            </Pressable>
          ))}
        </View>
        {s.prefs.quotes && <Txt v="bodyS" color={colors.textTertiary} center>“{quoteFor(today)}”</Txt>}
      </Screen>
    </View>
  );
}
