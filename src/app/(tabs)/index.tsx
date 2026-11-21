import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { CharacterCard } from '@/components/character';
import { MissionCard } from '@/components/mission';
import { ProgressBar, Ring } from '@/components/rpg';
import { Card, Emblem, IconButton, IconTile, Row, Screen, SectionHeader, tap, Txt } from '@/components/ui';
import { BOSSES } from '@/data/bosses';
import { ACHIEVEMENTS, LEADERS, SAMPLE_MESSAGES, WEEKLY_CHALLENGE } from '@/data/content';
import { pathStats } from '@/data/paths';
import { quoteFor } from '@/data/reset';
import { missedRun, NEXT_LEVEL, suggestions, todaysMissions } from '@/lib/adapt';
import { bossProgress } from '@/lib/boss';
import { addDays, dateKey, dayShort, daysBetween, greeting, lastDays, prettyDate } from '@/lib/dates';
import { DAILY_XP_CAP, rankFromXp, XP } from '@/lib/xp';
import { consistency, dayStats, isDone, isScheduled, recoverableDay, streak, totalXp, useApp, xpOn } from '@/store/app';
import { colors, fonts, radius } from '@/theme';

const QUICK: { icon: IconName; label: string; href: string }[] = [
  { icon: 'dumbbell', label: 'Workout', href: '/workout' },
  { icon: 'clock', label: 'Focus', href: '/timer?mode=focus' },
  { icon: 'target', label: 'Add goal', href: '/goal/new' },
  { icon: 'plus', label: 'Add task', href: '/quick-add?type=task' },
  { icon: 'flame', label: 'Challenge', href: '/challenges' },
  { icon: 'message', label: 'Check in', href: '/check-in' },
];

const PILLS: { label: string; icon: IconName; href: string }[] = [
  { label: 'Quest log', icon: 'flag', href: '/quests' },
  { label: 'Skill tree', icon: 'chart', href: '/tree' },
  { label: 'Bosses', icon: 'swords', href: '/bosses' },
  { label: 'Mission board', icon: 'calendar', href: '/planner' },
  { label: 'Game Master', icon: 'sparkles', href: '/coach' },
];

export default function Home() {
  const s = useApp();
  const today = dateKey();
  const total = totalXp(s);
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
  const monday = addDays(today, -((new Date().getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const activeBoss = BOSSES.filter((b) => s.bosses[b.id] && !s.bosses[b.id].wonAt).map((b) => bossProgress(b.id, s.bosses[b.id], s))[0];
  const topPaths = pathStats(s).filter((p) => !p.private && p.xp > 0).sort((a, b) => b.xp - a.xp).slice(0, 3);
  const headline = st.planned === 0 ? 'A rest day. Recovery is part of the game.'
    : st.done >= st.planned ? 'All missions complete. Your character grew today.'
      : st.done === 0 ? `${st.planned} missions are waiting. Your next level starts now.`
        : `${st.planned - st.done} missions left. You’re on a roll.`;

  return (
    <View style={{ flex: 1 }}>
      <Screen tabs>
        {/* ---- Header: greeting and today's headline ---------------------------------- */}
        <Row between>
          <Emblem size={28} />
          <View style={{ height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Txt v="bodyS">Day {daysBetween(dateKey(new Date(s.profile.joinedAt)), today) + 1}</Txt>
            <View style={{ paddingHorizontal: 6, height: 18, borderRadius: 6, backgroundColor: colors.accentSoft, justifyContent: 'center' }}><Txt v="caption" color={colors.accentLight}>{rk.rank.name.toUpperCase()}</Txt></View>
          </View>
          <IconButton icon="bell" label="Notifications" onPress={() => router.push('/notifications')} />
        </Row>
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: 6 }}>
          <Txt v="bodyS" color={colors.textSecondary}>{greeting()}, {s.profile.name || 'player'}</Txt>
          <Txt v="displayL" center style={{ fontFamily: fonts.regular, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 }}>{headline}</Txt>
        </View>

        {/* ---- Character ---------------------------------------------------------------- */}
        <CharacterCard compact onPress={() => router.push('/character')} />

        {/* ---- Shortcut pills ------------------------------------------------------------ */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {PILLS.map((p) => (
            <Pressable key={p.href} onPress={() => { tap(); router.push(p.href as never); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassCard }}>
              <Icon name={p.icon} size={14} color={colors.accentLight} />
              <Txt v="bodyS" color={colors.textSecondary}>{p.label}</Txt>
            </Pressable>
          ))}
        </ScrollView>

        {/* ---- Week strip ----------------------------------------------------------- */}
        <Row gap={4} style={{ justifyContent: 'space-between' }}>
          {week.map((d) => {
            const ds = dayStats(s, d);
            const isToday = d === today;
            const past = d < today;
            const hit = ds.done > 0 || ds.recovered;
            return (
              <View key={d} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: radius.lg, backgroundColor: isToday ? colors.bgElevated : 'transparent' }}>
                <Txt v="caption" color={isToday ? colors.textPrimary : colors.textTertiary}>{dayShort(d)}</Txt>
                {past && hit ? (
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.accentLight, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={12} color={colors.accentLight} strokeWidth={3} /></View>
                ) : (
                  <Txt v="bodyMStrong" color={isToday ? colors.textPrimary : past ? colors.textTertiary : colors.textSecondary} style={{ height: 22, lineHeight: 22 }}>{Number(d.slice(8))}</Txt>
                )}
              </View>
            );
          })}
        </Row>

        {/* ---- Next mission hero ------------------------------------------------------ */}
        {next ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Next mission: ${next.title}`} onPress={() => { tap(); router.push(`/mission/${next.id}` as never); }} style={({ pressed }) => [{ height: 230, borderRadius: radius.xxl, overflow: 'hidden', backgroundColor: colors.bgSurface, transform: [{ scale: pressed ? 0.99 : 1 }] }]}>
            <LinearGradient colors={[colors.heroTop, colors.heroMid, colors.bgSurface]} locations={[0, 0.6, 1]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={{ position: 'absolute', inset: 0 }} />
            <View style={{ position: 'absolute', right: -24, top: 6, opacity: 0.22 }}><Emblem size={190} /></View>
            <View style={{ flex: 1, padding: 16, justifyContent: 'space-between' }}>
              <Row between>
                <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 8, backgroundColor: colors.glass, justifyContent: 'center' }}><Txt v="bodyS">{prettyDate(today).split(',')[0]}</Txt></View>
                <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 8, backgroundColor: colors.accentSoft, flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="star" size={12} color={colors.accentLight} /><Txt v="bodyS" color={colors.accentLight}>Next up</Txt></View>
              </Row>
              <View style={{ gap: 8 }}>
                <Txt v="poster" numberOfLines={2}>{next.title.toUpperCase()}</Txt>
                <Row between>
                  <Txt v="bodyS" color={colors.textSecondary}>{next.useShort ? 'Short version' : `${next.minutes ?? 10} min`} · {next.time} · +{XP.habit[next.difficulty]} XP</Txt>
                  <View style={{ height: 34, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' }}><Txt v="bodyS" color={colors.textOnAccent} style={{ fontFamily: fonts.bold }}>START</Txt></View>
                </Row>
              </View>
            </View>
          </Pressable>
        ) : missions.length > 0 ? (
          <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
            <Icon name="check" size={28} color={colors.accentLight} />
            <Txt v="poster" center>ALL DONE TODAY</Txt>
            <Txt v="bodyS" color={colors.textSecondary} center>Every mission is complete. Rest, or add a task for tomorrow.</Txt>
          </Card>
        ) : null}

        {/* ---- Today's progress bar ------------------------------------------------- */}
        {st.planned > 0 && (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }} onPress={() => router.push('/report')}>
            <Ring progress={st.done / st.planned} size={48} stroke={4}><Txt v="caption">{Math.round((st.done / st.planned) * 100)}%</Txt></Ring>
            <View style={{ flex: 1 }}>
              <Txt v="headingS">Today’s progress</Txt>
              <Txt v="bodyS" color={colors.accentLight}>{st.done >= st.planned ? 'Everything done — see your report' : `Complete ${st.planned - st.done} more mission${st.planned - st.done > 1 ? 's' : ''}`}</Txt>
            </View>
            <Icon name="chevR" size={18} color={colors.textTertiary} />
          </Card>
        )}

        {/* ---- Special: active boss or the next one to fight ------------------------------ */}
        {activeBoss ? (
          <Card accent={colors.accent} onPress={() => router.push(`/boss/${activeBoss.boss.id}` as never)}>
            <Row between><Txt v="hudS" color={colors.accentLight}>BOSS FIGHT · DAY {activeBoss.day} OF {activeBoss.boss.days}</Txt><Icon name="swords" size={16} color={colors.accentLight} /></Row>
            <Txt v="headingM">{activeBoss.boss.name}</Txt>
            <ProgressBar progress={activeBoss.hp} height={8} color={colors.danger} />
            <Txt v="bodyS" color={colors.textSecondary}>{activeBoss.todayDone ? 'Today’s hit landed.' : `Today: ${activeBoss.boss.daily}`}</Txt>
          </Card>
        ) : (
          <Card onPress={() => router.push('/bosses' as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconTile icon="swords" color={colors.accentLight} />
            <View style={{ flex: 1 }}><Txt v="headingS">Choose a boss challenge</Txt><Txt v="bodyS" color={colors.textSecondary}>Turn a big goal into a fight with stages and a reward.</Txt></View>
            <Icon name="chevR" size={16} color={colors.textTertiary} />
          </Card>
        )}

        {/* ---- Skill development ------------------------------------------------------- */}
        {topPaths.length > 0 && (
          <Card onPress={() => router.push('/tree' as never)}>
            <Row between><Txt v="headingS">Skill development</Txt><Icon name="chevR" size={16} color={colors.textTertiary} /></Row>
            <Row gap={10}>
              {topPaths.map((p) => (
                <View key={p.id} style={{ flex: 1, gap: 6 }}>
                  <Row gap={6}><Icon name={p.icon} size={14} color={colors.accentLight} /><Txt v="bodyS">{p.name}</Txt></Row>
                  <Txt v="hudM">LV {p.level}</Txt>
                  <ProgressBar progress={p.progress} height={4} />
                </View>
              ))}
            </Row>
          </Card>
        )}

        {/* ---- Reset buttons -------------------------------------------------------- */}
        <Row gap={10}>
          <Pressable onPress={() => { tap(); router.push('/reset?kind=low'); }} style={{ flex: 1, height: 44, borderRadius: radius.pill, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
            <Txt v="bodyS" style={{ fontFamily: fonts.bold }}>FEELING LOW?</Txt>
          </Pressable>
          <Pressable onPress={() => { tap(); router.push('/reset?kind=comeback'); }} style={{ flex: 1, height: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Txt v="bodyS" style={{ fontFamily: fonts.bold }}>COMEBACK MODE</Txt>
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
            <SectionHeader title="Daily missions" action={arranging ? 'Done' : `${st.done}/${st.planned} · Arrange`} onAction={() => setArranging(!arranging)} />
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
