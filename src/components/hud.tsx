import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Crest, useCharacter } from '@/components/character';
import { Icon, type IconName } from '@/components/icon';
import { Flicker, PressScale } from '@/components/motion';
import { ProgressBar } from '@/components/rpg';
import { useStarterMarks } from '@/components/starter';
import { Row, tap, Txt } from '@/components/ui';
import { MILESTONES } from '@/lib/habits';
import { colors, radius, tint } from '@/theme';
import { duration } from '@/theme/motion';

// The Home "HUD": who you are in the game (crest, level, rank, XP), the one thing to do next, and the
// closest finish line. Every number here is read from real progress; nothing is pre-filled.

const fmt = (n: number) => n.toLocaleString('en-US');

/** Your character at a glance. The XP bar fills live as you complete things on this screen. */
export function HeroCard({ streak, best, done, scheduled, xpToday }: { streak: number; best: number; done: number; scheduled: number; xpToday: number }) {
  const { lv, rk, frame, effect, name, title } = useCharacter();

  return (
    <View style={{ borderRadius: radius.xxl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' }}>
      <PressScale accessibilityRole="button" accessibilityLabel={`${name}, level ${lv.level}, ${rk.rank.name}. ${fmt(lv.toNext)} XP to level ${lv.level + 1}. Open your character.`}
        onPress={() => { tap(); router.push('/character'); }} scaleTo={0.985}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, paddingBottom: 14 }}>
        <Crest stage={rk.index} size={76} frame={frame} effect={effect} />
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <View style={{ gap: 0 }}>
            <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{title.toUpperCase()}</Txt>
            <Txt v="headingL" numberOfLines={1}>Level {lv.level} · {rk.rank.name}</Txt>
          </View>
          <ProgressBar progress={lv.progress} height={10} />
          <Row between>
            <Txt v="caption" color={colors.textSecondary} style={{ fontVariant: ['tabular-nums'] }}>{fmt(lv.intoLevel)} / {fmt(lv.levelSize)} XP</Txt>
            <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{fmt(lv.toNext)} to level {lv.level + 1}</Txt>
          </Row>
        </View>
      </PressScale>
      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: colors.borderSubtle }}>
        <Stat icon="flame" value={streak > 0 ? `${streak}` : '0'} label={streak > 0 ? (best > streak ? `day streak · best ${best}` : 'day streak') : 'start a streak'} lit={streak > 0} flicker onPress={() => router.push('/stats' as never)} a11y="Open streaks and calendar" />
        <View style={{ width: 1, backgroundColor: colors.borderSubtle }} />
        <Stat icon="check" value={scheduled ? `${done}/${scheduled}` : '—'} label="done today" lit={scheduled > 0 && done === scheduled} onPress={() => router.push('/progress' as never)} a11y="Open progress" />
        <View style={{ width: 1, backgroundColor: colors.borderSubtle }} />
        <Stat icon="bolt" value={`+${xpToday}`} label="XP today" lit={xpToday > 0} onPress={() => router.push('/xp' as never)} a11y="Open XP history" />
      </View>
    </View>
  );
}

function Stat({ icon, value, label, lit, flicker, onPress, a11y }: { icon: IconName; value: string; label: string; lit: boolean; flicker?: boolean; onPress: () => void; a11y: string }) {
  const ic = <Icon name={icon} size={15} color={lit ? colors.textPrimary : colors.textTertiary} filled={lit && icon !== 'check'} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${value} ${label}. ${a11y}`} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flex: 1, minWidth: 0, paddingVertical: 11, paddingHorizontal: 8, alignItems: 'center', gap: 1, backgroundColor: pressed ? colors.bgElevated : 'transparent' })}>
      <Row gap={5}>{flicker ? <Flicker on={lit}>{ic}</Flicker> : ic}<Txt v="hudM" color={lit ? colors.textPrimary : colors.textSecondary}>{value}</Txt></Row>
      <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{label}</Txt>
    </Pressable>
  );
}

/** The one recommended action: a guided mission with its time, difficulty and reward. */
export function NextMission({ title, minutes, xp, difficulty, easy, onStart }: { title: string; minutes: number; xp: number; difficulty: string; easy?: boolean; onStart: () => void }) {
  return (
    <View style={{ gap: 12, padding: 16, borderRadius: radius.xxl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderStrong }}>
      <Row between>
        <Txt v="hudS" color={colors.accentLight}>{easy ? 'EASY RESTART' : 'NEXT QUEST'}</Txt>
        <Row gap={6}>
          <Tag text={`${minutes} min`} />
          <Tag text={difficulty} />
          {xp > 0 && <Tag text={`+${xp} XP`} strong />}
        </Row>
      </Row>
      <Txt v="headingL" numberOfLines={2}>{title}</Txt>
      <PressScale accessibilityRole="button" accessibilityLabel={`Start ${title}`} onPress={() => { tap(); onStart(); }}
        style={{ height: 50, borderRadius: radius.pill, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <Icon name="play" size={16} color={colors.textOnAccent} filled />
        <Txt v="bodyMStrong" color={colors.textOnAccent}>Start quest</Txt>
      </PressScale>
    </View>
  );
}

function Tag({ text, strong }: { text: string; strong?: boolean }) {
  return (
    <View style={{ paddingHorizontal: 8, height: 22, borderRadius: 11, justifyContent: 'center', backgroundColor: strong ? colors.accent : colors.bgElevated }}>
      <Txt v="caption" allowFontScaling={false} color={strong ? colors.textOnAccent : colors.textSecondary}>{text}</Txt>
    </View>
  );
}

/** The end of the day, remembered well (peak-end): what you did, and that tomorrow is ready. */
export function DayComplete({ xpToday, streak, count }: { xpToday: number; streak: number; count: number }) {
  return (
    <Animated.View entering={FadeIn.duration(duration.slow)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.xxl, backgroundColor: tint(colors.accent, 0.08), borderWidth: 1, borderColor: tint(colors.accent, 0.35) }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="trophy" size={22} color={colors.textOnAccent} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v="headingM">Day complete</Txt>
        <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{count} done · +{xpToday} XP{streak > 0 ? ` · ${streak}-day streak` : ''}. Rest well.</Txt>
      </View>
    </Animated.View>
  );
}

type Milestone = { key: string; title: string; left: string; progress: number; href: string; icon: IconName };

/**
 * The closest real finish line (goal-gradient): next level, next streak milestone, next first-mark or
 * next rank — whichever you're nearest to. One line, one bar.
 */
export function NextMilestone({ streak }: { streak: number }) {
  const { lv, rk } = useCharacter();
  const marks = useStarterMarks();
  const options: Milestone[] = [
    { key: 'level', title: `Level ${lv.level + 1}`, left: `${fmt(lv.toNext)} XP to go`, progress: lv.progress, href: '/xp', icon: 'bolt' },
  ];
  const nextStreak = MILESTONES.find((m) => m > streak);
  if (streak > 0 && nextStreak) options.push({ key: 'streak', title: `${nextStreak}-day streak`, left: `${nextStreak - streak} day${nextStreak - streak === 1 ? '' : 's'} to go`, progress: streak / nextStreak, href: '/stats', icon: 'flame' });
  const mark = marks.find((m) => !m.earned && m.progress > 0 && m.progress < 1);
  if (mark) options.push({ key: 'mark', title: mark.name, left: mark.hint, progress: mark.progress, href: '/achievements', icon: 'star' });
  if (rk.next && rk.progress > 0) {
    // Name the one requirement that's furthest behind, in plain words.
    const [xpReq, achReq, streakReq] = rk.requirements;
    const gap = (r?: { have: number; need: number }) => (r ? r.need - r.have : 0);
    const behind = [...rk.requirements].sort((a, b) => a.have / a.need - b.have / b.need)[0];
    const left = !behind || gap(behind) <= 0 ? 'Almost there'
      : behind === xpReq ? `${fmt(gap(xpReq))} XP to go`
        : behind === achReq ? `${gap(achReq)} more achievement${gap(achReq) === 1 ? '' : 's'}`
          : behind === streakReq ? `Best streak ${streakReq.need} days` : 'Almost there';
    options.push({ key: 'rank', title: `${rk.next.name} rank`, left, progress: rk.progress, href: '/rank', icon: 'crown' });
  }
  const m = options.filter((o) => o.progress < 1).sort((a, b) => b.progress - a.progress)[0];
  if (!m) return null;
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={`Next milestone: ${m.title}. ${m.left}.`} onPress={() => { tap(); router.push(m.href as never); }} scaleTo={0.985}
      style={{ gap: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      <Row between style={{ alignItems: 'flex-end' }}>
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <Row gap={6}><Icon name={m.icon} size={12} color={colors.accentLight} /><Txt v="caption" color={colors.textTertiary}>NEXT MILESTONE</Txt></Row>
          <Txt v="headingS" numberOfLines={1}>{m.title}</Txt>
        </View>
        <Txt v="caption" color={colors.textSecondary} numberOfLines={2} style={{ flexShrink: 1, maxWidth: '55%', textAlign: 'right' }}>{m.left}</Txt>
      </Row>
      <ProgressBar progress={m.progress} height={5} />
    </PressScale>
  );
}

/** Shown once, above the first quest, until the very first check-in: what to tap and what happens. */
export function FirstQuestHint() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.lg, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: tint(colors.accent, 0.5) }}>
      <Icon name="sparkles" size={16} color={colors.accentLight} />
      <Txt v="bodyS" style={{ flex: 1 }}>Done it? Tap the square on the right. You’ll see your XP land and earn your first mark.</Txt>
    </View>
  );
}
