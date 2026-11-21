import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { missionTarget } from '@/components/mission';
import { BigTimer, fmt, useTimer } from '@/components/timer';
import { Button, Card, Chip, Empty, IconTile, Pill, Row, Screen, success, Toggle, TopBar, Txt } from '@/components/ui';
import { missionInfo } from '@/data/missions';
import { missionKind } from '@/data/paths';
import { NEXT_LEVEL } from '@/lib/adapt';
import { dateKey } from '@/lib/dates';
import { XP } from '@/lib/xp';
import { isDone, useApp } from '@/store/app';
import { colors } from '@/theme';

const DIFF = { easy: 'EASY', medium: 'MEDIUM', hard: 'HARD' } as const;

/** Everything about one mission: what, why, how, how long, what counts — and START. */
export default function MissionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const h = s.habits.find((x) => x.id === id);
  const [timing, setTiming] = useState(false);
  const info = missionInfo(h?.mission);
  const minutes = h ? (h.useShort && info ? info.short.minutes : h.minutes ?? 10) : 10;
  const timer = useTimer(minutes * 60, () => success());
  if (!h) return <Screen><TopBar /><Empty icon="target" title="Mission not found" body="It may have been removed from your plan." /></Screen>;

  const today = dateKey();
  const done = isDone(s, h.id, today);
  const at = s.completedAt[`${h.id}:${today}`];
  const target = h.useShort ? null : missionTarget(h);
  const title = h.useShort && info ? info.short.title : h.title;
  const level = h.level ?? 'beginner';
  const complete = () => { success(); s.toggleHabit(h.id); timer.reset(); setTiming(false); router.back(); };

  const footer = done ? (
    <Button label="Request a correction" kind="ghost" onPress={() => router.push(`/correct?kind=habit&id=${h.id}` as never)} />
  ) : timing ? (
    <><Button label="I did it" onPress={complete} /><Button label="Stop timer" kind="ghost" onPress={() => { timer.reset(); setTiming(false); }} /></>
  ) : (
    <><Button label="Start mission" onPress={() => { s.acceptMission(title); if (target) router.push(target as never); else { setTiming(true); timer.start(); } }} />
      {!target && <Button label="Already done — mark complete" kind="ghost" onPress={complete} />}</>
  );

  return (
    <Screen footer={footer}>
      <TopBar title="" />
      <Row>
        <IconTile icon={h.icon} color={colors.accentLight} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="hudS" color={colors.accentLight}>{done ? `COMPLETED ${at ? new Date(at).toTimeString().slice(0, 5) : ''}` : missionKind(h).toUpperCase()}</Txt>
          <Txt v="poster">{title.toUpperCase()}</Txt>
        </View>
      </Row>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        <Pill label={`${minutes} MIN`} /><Pill label={DIFF[h.difficulty]} /><Pill label={`+${XP.habit[h.difficulty]} XP`} color={colors.accentLight} />
        {h.private && <Pill label="PRIVATE" />}
        {h.useShort && <Pill label="SHORT VERSION" color={colors.accentLight} />}
      </Row>

      {timing ? (
        <BigTimer value={fmt(timer.left)} progress={timer.progress} label={timer.running ? 'IN PROGRESS' : 'PAUSED'} />
      ) : (
        <>
          {h.detail && <Txt v="bodyL" color={colors.textSecondary}>{h.detail}</Txt>}
          {info && (
            <>
              <Card style={{ gap: 6 }}>
                <Txt v="hudS" color={colors.accentLight}>WHY IT MATTERS</Txt>
                <Txt v="bodyM">{info.why}</Txt>
              </Card>
              <Card style={{ gap: 8 }}>
                <Txt v="hudS" color={colors.accentLight}>HOW TO DO IT</Txt>
                {info.levels && <Txt v="bodyS" color={colors.textSecondary}>Your level: {info.levels[level]}</Txt>}
                {info.steps.map((st, i) => <Row key={st} gap={10} style={{ alignItems: 'flex-start' }}><Txt v="hudS" color={colors.accent} style={{ width: 14 }}>{i + 1}</Txt><Txt v="bodyM" style={{ flex: 1 }}>{st}</Txt></Row>)}
              </Card>
              <Card style={{ gap: 6 }}>
                <Txt v="hudS" color={colors.accentLight}>WHAT COUNTS AS DONE</Txt>
                <Row gap={8}><Icon name="check" size={16} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>{info.done}</Txt></Row>
              </Card>
            </>
          )}
          {!done && (
            <Card style={{ gap: 10 }}>
              <Txt v="hudS" color={colors.textSecondary}>ADJUST</Txt>
              {info && (
                <Row between>
                  <View style={{ flex: 1, paddingRight: 12 }}><Txt v="bodyMStrong">Short version</Txt><Txt v="bodyS" color={colors.textTertiary}>{info.short.title} · {info.short.minutes} min</Txt></View>
                  <Toggle label="Short version" value={!!h.useShort} onChange={(v) => s.updateHabit(h.id, { useShort: v })} />
                </Row>
              )}
              {info?.levels && (
                <Row gap={8}>{(['beginner', 'intermediate', 'advanced'] as const).map((l) => <Chip key={l} label={l[0].toUpperCase() + l.slice(1)} selected={level === l} onPress={() => s.updateHabit(h.id, { level: l })} />)}</Row>
              )}
              <Button label="Not today — move to tomorrow" kind="secondary" onPress={() => { s.skipToday(h.id); router.back(); }} />
              <Txt v="caption" color={colors.textTertiary}>Moving a mission isn’t a miss. It’s back on your list tomorrow.</Txt>
            </Card>
          )}
          <Card style={{ gap: 8 }}>
            <Txt v="hudS" color={colors.textSecondary}>REMINDER</Txt>
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              {([null, 5, 10, 30] as const).map((b) => <Chip key={String(b)} label={b === null ? 'Off' : `${b} min before`} selected={(h.remind?.before ?? 10) === b} onPress={() => s.updateHabit(h.id, { remind: { before: b, overdue: h.remind?.overdue ?? true } })} />)}
            </Row>
            <Row between><Txt v="bodyM">Nudge if still open 2 h later</Txt><Toggle label="Overdue nudge" value={h.remind?.overdue ?? true} onChange={(v) => s.updateHabit(h.id, { remind: { before: h.remind?.before ?? 10, overdue: v } })} /></Row>
            <Txt v="caption" color={colors.textTertiary}>At {h.time} · quiet hours {s.prefs.quietStart}–{s.prefs.quietEnd}</Txt>
          </Card>
          {h.level && h.level !== 'advanced' && <Txt v="caption" color={colors.textTertiary} center>Next level: {NEXT_LEVEL[h.level]}. Your coach will suggest it when you’re ready.</Txt>}
        </>
      )}
    </Screen>
  );
}
