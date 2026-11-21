import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Chip, Row, Screen, TopBar, Txt } from '@/components/ui';
import { PATHS } from '@/data/content';
import { pathById, pathOfHabit, pathStats } from '@/data/paths';
import { dateKey } from '@/lib/dates';
import { consistency, isDone, isScheduled, recoverableDay, streak, useApp } from '@/store/app';
import { colors, radius } from '@/theme';

type Msg = { from: 'coach' | 'me'; text: string };

/**
 * Coach preview. Answers come from built-in, evidence-based guidance and your own data.
 * The full AI coach (free-form chat, plan rewrites) is a Premium feature that needs the backend.
 */
export default function Coach() {
  const s = useApp();
  const premium = !!s.profile.premium;
  const path = PATHS.find((p) => s.profile.paths.includes(p.id));
  const today = dateKey();
  const todays = s.habits.filter((h) => isScheduled(h, today));
  const left = todays.filter((h) => !isDone(s, h.id, today));
  // Next best mission: what's left today, earliest first; easiest first after missed days.
  const next = [...left].sort((a, b) => (s.comebackStart ? ({ easy: 0, medium: 1, hard: 2 })[a.difficulty] - ({ easy: 0, medium: 1, hard: 2 })[b.difficulty] : 0) || a.time.localeCompare(b.time))[0];
  // Recommend the weakest path among the areas the user chose (never Spirituality unless they chose it).
  const chosen = new Set(s.profile.areas);
  const all = pathStats(s).filter((p) => !p.private || chosen.has('spiritual'));
  const recommend = [...all].filter((p) => p.xp < Math.max(...all.map((x) => x.xp), 1)).sort((a, b) => a.xp - b.xp)[0];
  const why = s.comebackStart ? 'You’re coming back after a break, so start with the easiest win.' : next ? `It’s planned for ${next.time} and moves your ${pathById(pathOfHabit(next)).name} path forward.` : '';
  const opener = left.length === 0
    ? `Everything’s done today, ${s.profile.name || 'friend'}. Rest well — recovery is part of the plan.`
    : `Your mission today: ${left.map((h, i) => `${i + 1}. ${h.title}`).join('  ')}. ${s.prefs.tone === 'direct' ? 'Start with the first one now.' : s.prefs.tone === 'calm' ? 'One at a time.' : 'You’ve got this — start small.'}`;
  const [msgs, setMsgs] = useState<Msg[]>([
    { from: 'coach', text: opener },
    { from: 'coach', text: `Consistency ${consistency(s)} · streak ${streak(s)} days. What do you want help with?` },
  ]);

  const answers: Record<string, () => string> = {
    'I missed some days': () => recoverableDay(s)
      ? 'That happens to everyone. You can still recover a recent day with a 5-minute comeback mission — it keeps your streak and consistency. The rule that matters: don’t miss twice.'
      : 'Start again with the smallest version of each habit today (2 minutes counts). Momentum returns faster than motivation.',
    'Make my plan easier': () => `Cut to your one most important habit for the next 7 days, and shrink it: “${s.habits[0]?.title ?? 'Read 10 pages'}” → a 2-minute version. Small, repeated wins build the confidence to add more.`,
    'Build a morning routine': () => 'Try 3 steps, same order daily: water → 5 min stretch or walk → plan the day (3 priorities). Attach it to a fixed cue like your alarm. Add steps only after 2 steady weeks.',
    'Why does my path work?': () => path ? `${path.name}: ${path.science}` : 'Pick a training path in your profile to get the science behind it.',
    'Am I overtraining?': () => 'Warning signs: sleep getting worse, performance dropping, constant soreness, low mood. If you see two or more, take 2–3 lighter days. Rest is part of training. For pain or health concerns, see a professional.',
  };

  const ask = (q: string) => setMsgs((m) => [...m, { from: 'me', text: q }, { from: 'coach', text: answers[q]() }]);

  return (
    <Screen footer={!premium ? <Button label="Unlock full AI coach" onPress={() => router.push('/premium?feature=coach')} /> : undefined}>
      <TopBar title="Game Master" />
      <Card style={{ gap: 6 }}>
        <Row gap={8}><Icon name="sparkles" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>{premium ? 'GAME MASTER' : 'GAME MASTER · PREVIEW'}</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Guidance based on habit and exercise research, never medical advice. {premium ? '' : 'Free-form chat and automatic plan updates come with Premium.'}</Txt>
      </Card>
      <View style={{ gap: 10 }}>
        {next && (
          <Card accent={colors.accent} onPress={() => router.push(`/mission/${next.id}` as never)}>
            <Txt v="hudS" color={colors.accentLight}>NEXT BEST MISSION</Txt>
            <Txt v="headingM">{next.title}</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>{why}</Txt>
          </Card>
        )}
        {recommend && (
          <Card onPress={() => router.push(`/tree/${recommend.id}` as never)}>
            <Txt v="hudS" color={colors.accentLight}>RECOMMENDED SKILL PATH</Txt>
            <Txt v="headingM">{recommend.name}</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>{recommend.xp === 0 ? `You haven’t trained ${recommend.name} yet. One small mission a week starts it.` : `${recommend.name} is your lowest path (level ${recommend.level}). A little attention here balances your character.`}</Txt>
          </Card>
        )}
        {msgs.map((m, i) => (
          <View key={i} style={{ alignSelf: m.from === 'me' ? 'flex-end' : 'flex-start', maxWidth: '88%', backgroundColor: m.from === 'me' ? colors.accent : colors.bgSurface, borderRadius: radius.lg, borderWidth: m.from === 'me' ? 0 : 1, borderColor: colors.borderSubtle, padding: 14 }}>
            <Txt v="bodyM" color={m.from === 'me' ? colors.textOnAccent : colors.textPrimary}>{m.text}</Txt>
          </View>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {Object.keys(answers).map((q) => <Chip key={q} label={q} onPress={() => ask(q)} />)}
      </ScrollView>
    </Screen>
  );
}
