import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { confirmDelete, Field, Scale } from '@/components/break';
import { Icon, type IconName } from '@/components/icon';
import {
  countdown, MilestoneCelebrations, MilestoneTimeline, ProgressRing, QuitClock, QuitStat, SafetyCard, Tray, TrayOption, useNow, useQuitMilestoneCheck, WhenPicker,
} from '@/components/quit';
import { Button, Card, IconButton, Label, Row, Screen, SectionHeader, success, tap, TopBar, Txt } from '@/components/ui';
import { patterns, timeBucket } from '@/lib/break-core';
import {
  formatMoney, humanDuration, longestMs, milestoneLabel, moneySaved, parts, progress, quitGuidance, usageAvoided, usedInWindow, type QuitTimer,
} from '@/lib/quit-core';
import { useApp } from '@/store/app';
import { colors, gutter, radius, tint } from '@/theme';

type Tab = 'progress' | 'support' | 'history' | 'notes';
const fmtDate = (ms: number, time = false) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}) });

/** One quit timer: the live clock, milestones, money, support, history and notes. */
export default function QuitDashboard() {
  const { id, tab: tabParam } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const t = useApp((s) => s.quit.timers.find((x) => x.id === id));
  const [tab, setTab] = useState<Tab>(tabParam ?? 'progress');
  const now = useNow(1000);
  const { width } = useWindowDimensions();
  useQuitMilestoneCheck();
  if (!t) return <Screen><TopBar title="Quit Counter" /><Txt v="bodyM" color={colors.textSecondary}>This timer was deleted.</Txt></Screen>;

  const pr = progress(t, now);
  const p = parts(t.startedAt, now);
  const money = moneySaved(t, now);
  const avoided = usageAvoided(t, now);
  const ring = Math.max(200, Math.min(width - gutter * 2 - 48, 260));
  // The ring shows the biggest unit that isn't zero; the clock below has the exact time.
  const big = p.days >= 1 ? { n: p.days, u: p.days === 1 ? 'DAY' : 'DAYS' } : p.hours >= 1 ? { n: p.hours, u: p.hours === 1 ? 'HOUR' : 'HOURS' } : { n: p.minutes, u: p.minutes === 1 ? 'MINUTE' : 'MINUTES' };

  return (
    <Screen footer={!t.archivedAt ? <Button label="I’m having an urge" icon="shield" onPress={() => router.push(`/break/urge?quit=${t.id}` as never)} /> : undefined}>
      <TopBar title={t.title} right={<IconButton icon="edit" label="Edit timer" onPress={() => router.push(`/break/quit/new?id=${t.id}` as never)} />} />
      <MilestoneCelebrations t={t} />

      <Card style={{ alignItems: 'center', gap: 16, paddingVertical: 20 }}>
        <ProgressRing progress={pr.fraction} size={ring}>
          <Icon name="shield" size={16} color={colors.textTertiary} />
          <Txt v="hudXL" allowFontScaling={false} style={{ fontSize: big.n >= 100 ? ring * 0.2 : ring * 0.26, lineHeight: ring * 0.3, marginTop: 2 }}>{big.n}</Txt>
          <Txt v="hudS" allowFontScaling={false} color={colors.textSecondary} style={{ letterSpacing: 3, marginTop: -2 }}>{big.u}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, maxWidth: '100%', paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.borderStrong }}>
            <Icon name={pr.next ? 'flag' : 'star'} size={11} color={colors.accentLight} />
            <Label v="caption" color={colors.textSecondary} style={{ flexShrink: 1 }}>{pr.next ? `${milestoneLabel(pr.next)} in ${countdown(pr.remainingMs)}` : 'All milestones reached'}</Label>
          </View>
        </ProgressRing>
        <QuitClock t={t} now={now} />
        {t.archivedAt && <Txt v="bodyS" color={colors.textTertiary}>Archived {fmtDate(t.archivedAt)}. The timer is paused here; history is kept.</Txt>}
      </Card>

      <Row gap={8} style={{ alignItems: 'stretch' }}>
        <QuitStat value={humanDuration(longestMs(t, now))} label="longest period" />
        <QuitStat value={new Date(t.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} label={t.periods.length ? 'current start' : 'started'} />
        <QuitStat value={String(Object.keys(t.milestones).length)} label="milestones" />
      </Row>
      {(money !== null || avoided !== null) && (
        <Row gap={8} style={{ alignItems: 'stretch' }}>
          {money !== null && <QuitStat value={formatMoney(money, t.money!.currency)} label="not spent (estimate)" />}
          {avoided !== null && <QuitStat value={avoided.toLocaleString()} label={`${t.usage!.unit} not used (estimate)`} />}
        </Row>
      )}

      {t.goal === 'reduce' && t.limit && !t.archivedAt && <LimitCard t={t} now={now} />}

      {!t.archivedAt && <Button label="Record a setback" kind="secondary" onPress={() => router.push(`/break/quit/setback?id=${t.id}` as never)} />}

      <Tray label="Sections">
        <TrayOption on={tab === 'progress'} onPress={() => setTab('progress')} label="Progress" />
        <TrayOption on={tab === 'support'} onPress={() => setTab('support')} label="Support" />
        <TrayOption on={tab === 'history'} onPress={() => setTab('history')} label="History" />
        <TrayOption on={tab === 'notes'} onPress={() => setTab('notes')} label="Notes" />
      </Tray>

      {tab === 'progress' && (
        <>
          <Card><MilestoneTimeline t={t} now={now} /></Card>
        </>
      )}
      {tab === 'support' && <Support t={t} now={now} />}
      {tab === 'history' && <History t={t} now={now} />}
      {tab === 'notes' && <Notes t={t} />}

      <Manage t={t} />
    </Screen>
  );
}

function LimitCard({ t, now }: { t: QuitTimer; now: number }) {
  const log = useApp((s) => s.logQuitUse);
  const used = usedInWindow(t, now);
  const over = used > t.limit!.amount;
  return (
    <Card>
      <Row between>
        <Txt v="bodyMStrong">{t.limit!.per === 'day' ? 'Today' : 'Last 7 days'}</Txt>
        <Txt v="hudM" color={over ? colors.danger : colors.textPrimary}>{used} / {t.limit!.amount} {t.limit!.unit}</Txt>
      </Row>
      <Row gap={8}>
        <Button label="Log 1" kind="secondary" style={{ flex: 1, height: 44 }} onPress={() => log(t.id, 1)} />
        {over && <Button label="Over my limit" kind="ghost" style={{ flex: 1, height: 44 }} onPress={() => router.push(`/break/quit/setback?id=${t.id}` as never)} />}
      </Row>
      {over && <Txt v="bodyS" color={colors.textSecondary}>Over your limit.</Txt>}
    </Card>
  );
}

function Support({ t, now }: { t: QuitTimer; now: number }) {
  const insight = patterns(t.logs).insights[0] ?? null;
  const g = quitGuidance(t, now, insight);
  return (
    <>
      <Card accent={colors.accent}>
        <Row gap={8}><Icon name="sparkles" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>TODAY</Txt></Row>
        <Txt v="headingS">{g.focus}</Txt>
        {g.steps.map((x, i) => <Row key={i} gap={10} style={{ alignItems: 'flex-start' }}><Txt v="hudM" color={colors.accentLight}>{i + 1}</Txt><Txt v="bodyM" style={{ flex: 1 }}>{x}</Txt></Row>)}
        <Txt v="bodyS" color={colors.textSecondary}>{g.encouragement}</Txt>
      </Card>
      {t.plan.reasons ? <Card><Txt v="hudS" color={colors.accentLight}>YOUR REASON</Txt><Txt v="bodyM">{t.plan.reasons}</Txt></Card> : null}
      <Card>
        <Txt v="hudS" color={colors.accentLight}>WHEN A CRAVING COMES</Txt>
        <Txt v="bodyM">Wait 10 minutes and do something else:</Txt>
        {g.alternatives.slice(0, 4).map((r) => <Row key={r} gap={10}><Icon name="check" size={14} color={colors.textSecondary} /><Txt v="bodyM" style={{ flex: 1 }}>{r}</Txt></Row>)}
      </Card>
      <Card>
        <Txt v="hudS" color={colors.accentLight}>YOUR TRIGGERS</Txt>
        {insight ? <Txt v="bodyM">{insight}</Txt> : t.plan.triggers.length ? <Txt v="bodyM">{t.plan.triggers.join(' · ')}</Txt> : <Txt v="bodyS" color={colors.textSecondary}>None yet.</Txt>}
      </Card>
      <Card>
        <Txt v="hudS" color={colors.accentLight}>CHANGE YOUR SURROUNDINGS</Txt>
        {g.strategies.map((e) => <Row key={e} gap={10}><Icon name="check" size={14} color={colors.textSecondary} /><Txt v="bodyM" style={{ flex: 1 }}>{e}</Txt></Row>)}
      </Card>
      <Button label="My quit plan" kind="secondary" icon="edit" onPress={() => router.push(`/break/quit/plan?id=${t.id}` as never)} />
      <SafetyCard category={t.category} />
      <Txt v="caption" color={colors.textTertiary}>Not medical advice.</Txt>
    </>
  );
}

function History({ t, now }: { t: QuitTimer; now: number }) {
  const del = useApp((s) => s.deleteQuitLog);
  const longest = longestMs(t, now);
  const periods = [...t.periods, { start: t.startedAt, end: now }].reverse();
  return (
    <>
      <SectionHeader title="Periods" />
      {periods.map((p, i) => (
        <Row key={p.start} gap={10}>
          <Icon name={p.end - p.start === longest ? 'trophy' : 'clock'} size={16} color={p.end - p.start === longest ? colors.accent : colors.textTertiary} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="bodyMStrong" numberOfLines={1}>{humanDuration(p.end - p.start)}{i === 0 ? ' · now' : ''}{p.end - p.start === longest ? ' · longest' : ''}</Txt>
            <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{fmtDate(p.start)} – {i === 0 ? 'today' : fmtDate(p.end)}</Txt>
          </View>
        </Row>
      ))}
      <SectionHeader title={`Cravings and setbacks · ${t.logs.length}`} />
      {!t.logs.length && <Txt v="bodyS" color={colors.textSecondary}>Nothing recorded yet.</Txt>}
      {t.logs.length > 0 && (
        <View style={{ borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
          {t.logs.slice(0, 60).map((l, n) => {
            const setback = l.kind === 'setback';
            const handled = !setback && l.outcome === 'resisted';
            const trigger = [l.trigger.emotions.join(', '), l.trigger.place, l.trigger.people, l.trigger.before && `before: ${l.trigger.before}`].filter(Boolean).join(' · ');
            return (
              <View key={l.id} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, paddingLeft: 14, paddingRight: 6, borderTopWidth: n ? 1 : 0, borderTopColor: colors.borderSubtle }}>
                <View style={{ width: 32, height: 32, borderRadius: 11, marginTop: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: setback ? tint(colors.danger, 0.12) : handled ? tint(colors.success, 0.14) : colors.bgElevated }}>
                  <Icon name={setback ? 'refresh' : handled ? 'check' : 'bolt'} size={15} color={setback ? colors.danger : handled ? colors.success : colors.textSecondary} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Row between gap={8}>
                    <Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{setback ? (l.restarted ? 'Setback · timer restarted' : 'Setback') : handled ? 'Craving handled' : 'Craving'}</Txt>
                    <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{fmtDate(l.at)}</Txt>
                  </Row>
                  <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{timeBucket(l.at)}{trigger ? ` · ${trigger}` : ''}</Txt>
                  {l.replacement && <Txt v="bodyS" color={colors.textSecondary}>Instead: {l.replacement}{l.minutes ? ` (${l.minutes} min)` : ''}</Txt>}
                  {l.note && <Txt v="bodyS">“{l.note}”</Txt>}
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Delete this record" hitSlop={6}
                  onPress={() => { tap(); confirmDelete('Delete this record?', 'It’s removed for good. Your timer and periods don’t change.', () => del(t.id, l.id)); }}
                  style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.bgElevated : 'transparent' })}>
                  <Icon name="trash" size={15} color={colors.textTertiary} />
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
    </>
  );
}

function Notes({ t }: { t: QuitTimer }) {
  const add = useApp((s) => s.addQuitNote);
  const del = useApp((s) => s.deleteQuitNote);
  const [text, setText] = useState('');
  const [mood, setMood] = useState(3);
  return (
    <>
      <Field value={text} onChangeText={setText} placeholder="A reflection, what helped today, how you feel…" multiline />
      <Scale value={mood} onChange={setMood} low="Hard day" high="Great day" />
      <Button label="Save note" kind="secondary" disabled={!text.trim()} onPress={() => { add(t.id, text, mood); setText(''); success(); }} />
      {t.notes.map((n) => (
        <Card key={n.id} style={{ gap: 6 }}>
          <Row between><Txt v="caption" color={colors.textTertiary}>{fmtDate(n.at, true)}{n.mood ? ` · ${n.mood}/5` : ''}</Txt>
            <Pressable accessibilityRole="button" accessibilityLabel="Delete this note" hitSlop={8} onPress={() => { tap(); confirmDelete('Delete this note?', 'It’s removed for good.', () => del(t.id, n.id)); }}>
              <Icon name="trash" size={15} color={colors.textTertiary} />
            </Pressable></Row>
          <Txt v="bodyM">{n.text}</Txt>
        </Card>
      ))}
    </>
  );
}

function Manage({ t }: { t: QuitTimer }) {
  const setStart = useApp((s) => s.setQuitStart);
  const archive = useApp((s) => s.archiveQuit);
  const remove = useApp((s) => s.deleteQuit);
  const [editing, setEditing] = useState(false);
  const [start, setStartLocal] = useState(t.startedAt);
  const floor = t.periods.at(-1)?.end;
  return (
    <>
      <SectionHeader title="Manage" />
      {editing && !t.archivedAt ? (
        <View style={{ gap: 8 }}>
          <WhenPicker value={start} onChange={setStartLocal} min={floor} />
          <Row gap={8}>
            <Button label="Save start" style={{ flex: 1, height: 44 }} onPress={() => { setStart(t.id, start); setEditing(false); }} />
            <Button label="Cancel" kind="secondary" style={{ flex: 1, height: 44 }} onPress={() => setEditing(false)} />
          </Row>
        </View>
      ) : (
        <View style={{ borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
          {([
            ...(!t.archivedAt ? [{ icon: 'calendar', title: 'Edit start date', sub: 'Correct when you really started', onPress: () => { setStartLocal(t.startedAt); setEditing(true); } }] : []),
            { icon: 'bell', title: 'Reminders and notifications', sub: 'Milestones, check-ins, quiet hours', onPress: () => router.push('/break/quit/settings' as never) },
            { icon: 'archive', title: t.archivedAt ? 'Restore timer' : 'Archive', sub: t.archivedAt ? 'Bring it back to your list' : 'Hide it and keep its history', onPress: () => archive(t.id, !t.archivedAt) },
            { icon: 'trash', title: 'Delete timer', sub: 'Removes it and all its records', danger: true, onPress: () => confirmDelete('Delete this timer?', 'Its periods, milestones, cravings, setbacks and notes are removed from this phone and from your account for good. XP you already earned stays.', () => { remove(t.id); router.back(); }) },
          ] as { icon: IconName; title: string; sub: string; danger?: boolean; onPress: () => void }[]).map((r, n) => (
            <Pressable key={r.title} accessibilityRole="button" accessibilityLabel={r.title} accessibilityHint={r.sub} onPress={() => { tap(); r.onPress(); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: pressed ? colors.bgElevated : 'transparent', borderTopWidth: n ? 1 : 0, borderTopColor: colors.borderSubtle })}>
              <View style={{ width: 32, height: 32, borderRadius: 11, backgroundColor: r.danger ? tint(colors.danger, 0.12) : colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={r.icon} size={16} color={r.danger ? colors.danger : colors.textPrimary} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Txt v="bodyMStrong" numberOfLines={1} color={r.danger ? colors.danger : colors.textPrimary}>{r.title}</Txt>
                <Txt v="caption" numberOfLines={1} color={colors.textTertiary}>{r.sub}</Txt>
              </View>
              {!r.danger && <Icon name="chevR" size={14} color={colors.textTertiary} />}
            </Pressable>
          ))}
        </View>
      )}
      <Row gap={6} style={{ justifyContent: 'center', alignItems: 'flex-start', paddingHorizontal: 8 }}>
        <View style={{ paddingTop: 2 }}><Icon name="lock" size={11} color={colors.textTertiary} /></View>
        <Txt v="caption" color={colors.textTertiary} style={{ flexShrink: 1 }}>Private to you</Txt>
      </Row>
    </>
  );
}
