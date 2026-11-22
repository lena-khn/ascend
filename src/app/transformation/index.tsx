import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { AREA_LABEL, ProofThumb, promiseStatus, StatBox } from '@/components/transformation';
import { Button, Card, Chip, Row, Screen, SectionHeader, tap, TopBar, Txt } from '@/components/ui';
import { ACHIEVEMENTS } from '@/data/content';
import { bookById } from '@/data/books';
import { exerciseById } from '@/data/training';
import { addDays, dateKey, daysBetween, prettyDate } from '@/lib/dates';
import { bestStreakOf, isArchived, streakOf } from '@/lib/habits';
import { useApp, type PhotoAngle, type Proof } from '@/store/app';
import { colors, radius } from '@/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ANGLES: PhotoAngle[] = ['front', 'side', 'back', 'face'];
type Tab = 'timeline' | 'body' | 'growth' | 'letters';
type Entry = { key: string; date: string; at: number; icon: IconName; title: string; sub?: string; proof?: Proof; uri?: string; href?: string; area: 'body' | 'mind' | 'skills' | 'other' | 'milestone' };

function confirm(title: string, body: string, ok: string, run: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${body}`)) run(); return; }
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: ok, style: 'destructive', onPress: run }]);
}

/**
 * My Transformation: the promise, and the evidence. A visual record of the journey from who
 * you are today to who you want to become. Everything here is private and stays on this device.
 */
export default function Transformation() {
  const s = useApp();
  const [tab, setTab] = useState<Tab>('timeline');
  const p = s.promises.at(-1);
  const st = promiseStatus(p);
  const minor = s.assessment?.age === '13–17';

  return (
    <Screen>
      <TopBar title="My transformation" />

      {/* The promise */}
      {p && st ? (
        <Pressable onPress={() => { tap(); router.push('/promise'); }} style={{ padding: 18, gap: 10, borderRadius: radius.xxl, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
          <Row between>
            <Txt v="hudS" color={colors.accentLight}>{st.started ? `DAY ${st.day} OF ${st.total}` : `STARTS ${prettyDate(p.startDate).toUpperCase()}`}</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>Reread my promise →</Txt>
          </Row>
          <Txt v="headingM">{p.vision || 'Becoming who I want to be'}</Txt>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.bgRaised, overflow: 'hidden' }}>
            <View style={{ width: `${st.progress * 100}%`, height: 6, backgroundColor: colors.accent }} />
          </View>
          <Txt v="caption" color={colors.textTertiary}>{st.finished ? 'Promise complete — time to renew.' : `${st.total - st.day} days to go · ends ${prettyDate(st.ends)}`}</Txt>
        </Pressable>
      ) : (
        <Card accent={colors.accent}>
          <Txt v="headingM">Start with a promise</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Write down where you are, who you want to become and why. Sign it. Everything you record here becomes proof that you’re keeping it.</Txt>
          <Button label="Make my promise" onPress={() => router.push('/promise')} />
        </Card>
      )}

      {/* Quick capture */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>
        {([
          ['image', 'Show your work', '/proof/new'],
          ...(minor ? [] : [['user', 'Photo set', '/proof/new?angle=front']]),
          ['chart', 'Measurements', '/transformation/measure'],
          ['lock', 'Journal', '/proof/new?kind=journal'],
          ['pen', 'Letter to future me', '/letters/new'],
        ] as [IconName, string, string][]).map(([icon, label, href]) => (
          <Pressable key={label} onPress={() => { tap(); router.push(href as never); }} style={{ width: 92, paddingVertical: 14, alignItems: 'center', gap: 8, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <Icon name={icon} size={20} color={colors.accentLight} />
            <Txt v="caption" color={colors.textSecondary} center>{label}</Txt>
          </Pressable>
        ))}
      </ScrollView>

      <Row gap={8}>
        {(['timeline', 'body', 'growth', 'letters'] as Tab[]).map((t) => <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} selected={tab === t} onPress={() => setTab(t)} />)}
      </Row>

      {tab === 'timeline' && <Timeline />}
      {tab === 'body' && <Body minor={minor} />}
      {tab === 'growth' && <Growth />}
      {tab === 'letters' && <Letters />}

      <Card style={{ gap: 8 }}>
        <Row gap={8}><Icon name="shield" size={16} color={colors.textSecondary} /><Txt v="headingS">Your privacy</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Photos, videos, journals, letters and measurements are private by default and stored only on this device. They’re never uploaded, never part of your cloud backup, never on leaderboards and never used for anything else.</Txt>
        <Button label="Delete all transformation data" kind="ghost" icon="trash" onPress={() => confirm('Delete everything?', 'All transformation photos, videos, journal entries, letters and measurements will be permanently removed from this device. Your promise, habits and XP stay.', 'Delete all', s.wipeTransformation)} />
      </Card>
    </Screen>
  );
}

function Timeline() {
  const s = useApp();
  const [filter, setFilter] = useState<'all' | 'body' | 'mind' | 'skills' | 'milestone'>('all');
  const entries: Entry[] = [
    ...s.proofs.map((p): Entry => ({ key: p.id, date: p.date, at: p.at, icon: 'image', title: p.kind === 'number' ? `${p.value} ${p.unit ?? ''}` : p.kind === 'journal' ? 'Journal entry' : p.angle ? `${p.angle[0].toUpperCase()}${p.angle.slice(1)} photo` : p.text?.split('\n')[0] || (p.kind === 'video' ? 'Video' : 'Photo'), sub: [p.habitId ? s.habits.find((h) => h.id === p.habitId)?.title : null, AREA_LABEL[p.area], p.visibility === 'friends' ? 'shared' : 'private'].filter(Boolean).join(' · '), proof: p, href: `/proof/${p.id}`, area: p.area })),
    ...s.photos.map((p): Entry => ({ key: p.id, date: p.date, at: new Date(p.date).getTime(), icon: 'image', title: p.note || 'Glow-up photo', sub: 'Body · private', uri: p.uri, area: 'body' })),
    ...s.measurements.map((m): Entry => ({ key: m.id, date: m.date, at: new Date(m.date).getTime(), icon: 'chart', title: [m.weight && `${m.weight} ${m.unit === 'metric' ? 'kg' : 'lb'}`, m.waist && `waist ${m.waist}`].filter(Boolean).join(' · ') || 'Measurements', sub: 'Body · private', href: '/transformation/measure', area: 'body' })),
    ...s.reviews.map((r): Entry => ({ key: `r-${r.week}`, date: addDays(r.week, 6), at: r.at, icon: 'chart', title: 'Weekly review', sub: r.priorities.length ? `Focus: ${r.priorities.join(', ')}` : `${r.stats.habits} check-ins`, href: `/review?week=${r.week}`, area: 'milestone' })),
    ...s.letters.map((l): Entry => ({ key: `l-${l.id}`, date: l.writtenOn, at: l.writtenAt, icon: 'pen', title: l.openedAt ? 'Letter to future me · opened' : 'Letter to future me · sealed', sub: l.openedAt ? `Opened ${prettyDate(dateKey(new Date(l.openedAt)))}` : `Opens ${prettyDate(l.openOn)}`, href: `/letters/${l.id}`, area: 'milestone' })),
    ...s.promises.map((p): Entry => ({ key: `p-${p.id}`, date: dateKey(new Date(p.signedAt)), at: p.signedAt, icon: 'pen', title: p.renewalOf ? 'Renewed my promise' : 'Made my promise', sub: `${p.days} days`, href: '/promise', area: 'milestone' })),
    ...ACHIEVEMENTS.filter((a) => s.achievements[a.id]).map((a): Entry => ({ key: `a-${a.id}`, date: dateKey(new Date(s.achievements[a.id])), at: s.achievements[a.id], icon: 'star', title: a.name, sub: a.detail, area: 'milestone' })),
  ].filter((e) => filter === 'all' || e.area === filter).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);

  const months: { label: string; items: Entry[] }[] = [];
  for (const e of entries) {
    const label = `${MONTHS[Number(e.date.slice(5, 7)) - 1]} ${e.date.slice(0, 4)}`;
    if (months.at(-1)?.label !== label) months.push({ label, items: [] });
    months.at(-1)!.items.push(e);
  }

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(['all', 'body', 'mind', 'skills', 'milestone'] as const).map((f) => <Chip key={f} label={f === 'all' ? 'All' : f === 'milestone' ? 'Milestones' : AREA_LABEL[f]} selected={filter === f} onPress={() => setFilter(f)} />)}
      </ScrollView>
      {months.length === 0 && (
        <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
          <Icon name="image" size={28} color={colors.textTertiary} />
          <Txt v="headingS" center>Your story starts here</Txt>
          <Txt v="bodyS" color={colors.textSecondary} center>Record a starting photo, a number or a few words. In a month you’ll be glad you did.</Txt>
        </Card>
      )}
      {months.map((m) => (
        <View key={m.label} style={{ gap: 8 }}>
          <Row between>
            <Txt v="headingS">{m.label}</Txt>
            <Pressable onPress={() => router.push(`/transformation/month?m=${m.items[0].date.slice(0, 7)}` as never)}><Txt v="bodyS" color={colors.accentLight}>Monthly report →</Txt></Pressable>
          </Row>
          {m.items.map((e) => (
            <Pressable key={e.key} disabled={!e.href} onPress={() => { tap(); router.push(e.href as never); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
              {e.proof ? <ProofThumb proof={e.proof} size={52} /> : e.uri ? <Image source={{ uri: e.uri }} style={{ width: 52, height: 52, borderRadius: 12 }} /> : (
                <View style={{ width: 52, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: e.area === 'milestone' ? colors.accentSoft : colors.bgElevated }}><Icon name={e.icon} size={20} color={colors.accentLight} /></View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="bodyMStrong" numberOfLines={1}>{e.title}</Txt>
                <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{prettyDate(e.date)}{e.sub ? ` · ${e.sub}` : ''}</Txt>
              </View>
              {e.href && <Icon name="chevR" size={16} color={colors.textTertiary} />}
            </Pressable>
          ))}
        </View>
      ))}
    </>
  );
}

function Body({ minor }: { minor: boolean }) {
  const s = useApp();
  const [angle, setAngle] = useState<PhotoAngle>('front');
  const shots = s.proofs.filter((p) => p.kind === 'photo' && p.angle === angle && p.uri).sort((a, b) => a.date.localeCompare(b.date));
  const [aId, setAId] = useState<string | null>(null);
  const [bId, setBId] = useState<string | null>(null);
  const a = shots.find((x) => x.id === aId) ?? shots[0];
  const b = shots.find((x) => x.id === bId) ?? shots.at(-1);
  const m = [...s.measurements].sort((x, y) => x.date.localeCompare(y.date));
  const first = m[0];
  const last = m.at(-1);
  const prs = Object.entries(s.prs).slice(0, 6);

  return (
    <>
      {minor ? <Card><Txt v="bodyS" color={colors.textSecondary}>Body and face photos are off for under-18 accounts. Track strength and habits instead — that’s the progress that matters most.</Txt></Card> : (
        <>
          <SectionHeader title="Progress photos" action="New set" onAction={() => router.push(`/proof/new?angle=${angle}` as never)} />
          <Row gap={8}>{ANGLES.map((x) => <Chip key={x} label={`${x[0].toUpperCase()}${x.slice(1)} · ${s.proofs.filter((p) => p.angle === x).length}`} selected={angle === x} onPress={() => { setAngle(x); setAId(null); setBId(null); }} />)}</Row>
          {shots.length === 0 ? (
            <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 22 }}>
              <Icon name="image" size={26} color={colors.textTertiary} />
              <Txt v="bodyS" color={colors.textSecondary} center>No {angle} photos yet. Take your starting photo: same spot, same light, same pose each time.</Txt>
              <Button label={`Take a ${angle} photo`} kind="secondary" onPress={() => router.push(`/proof/new?angle=${angle}` as never)} />
            </Card>
          ) : (
            <>
              {/* Before / after */}
              <Row gap={8} style={{ alignItems: 'flex-start' }}>
                {[a, b].map((x, i) => x && (
                  <Pressable key={i} onPress={() => router.push(`/proof/${x.id}` as never)} style={{ flex: 1, gap: 6 }}>
                    <Image source={{ uri: x.uri }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.lg }} contentFit="cover" />
                    <Txt v="caption" color={colors.textSecondary} center>{i === 0 ? 'Before' : 'Now'} · {prettyDate(x.date)}</Txt>
                  </Pressable>
                ))}
              </Row>
              {a && b && a.id !== b.id && <Txt v="bodyS" color={colors.accentLight} center>{daysBetween(a.date, b.date)} days apart</Txt>}
              {shots.length > 2 && (
                <>
                  <Txt v="caption" color={colors.textTertiary}>Tap to choose: first tap sets “Before”, second sets “Now”.</Txt>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {shots.map((x) => (
                      <Pressable key={x.id} onPress={() => { tap(); if (!aId || (aId && bId)) { setAId(x.id); setBId(null); } else setBId(x.id); }}>
                        <Image source={{ uri: x.uri }} style={{ width: 58, height: 76, borderRadius: 10, borderWidth: 2, borderColor: x.id === a?.id || x.id === b?.id ? colors.accent : 'transparent' }} />
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              )}
            </>
          )}
        </>
      )}

      <SectionHeader title="Measurements" action="Add" onAction={() => router.push('/transformation/measure' as never)} />
      {last ? (
        <Card>
          <Row between>
            {([['weight', last.unit === 'metric' ? 'kg' : 'lb'], ['waist', last.unit === 'metric' ? 'cm' : 'in'], ['chest', last.unit === 'metric' ? 'cm' : 'in'], ['arms', last.unit === 'metric' ? 'cm' : 'in']] as const).map(([k, u]) => (
              <View key={k} style={{ alignItems: 'center', gap: 2 }}>
                <Txt v="hudM">{last[k] ?? '–'}</Txt>
                <Txt v="caption" color={colors.textTertiary}>{k} {u}</Txt>
                {first && first !== last && first[k] !== undefined && last[k] !== undefined && <Txt v="caption" color={colors.textSecondary}>{last[k]! - first[k]! > 0 ? '+' : ''}{Math.round((last[k]! - first[k]!) * 10) / 10}</Txt>}
              </View>
            ))}
          </Row>
          <Txt v="caption" color={colors.textTertiary}>{m.length} entries · latest {prettyDate(last.date)}{first !== last ? ` · change since ${prettyDate(first.date)}` : ''}</Txt>
        </Card>
      ) : <Txt v="bodyS" color={colors.textTertiary}>Optional. Weight and a tape measure tell a fuller story than the scale alone.</Txt>}

      <SectionHeader title="Strength records" />
      {prs.length ? (
        <Card style={{ gap: 8 }}>
          {prs.map(([ex, v]) => <Row key={ex} between><Txt v="bodyM">{exerciseById(ex)?.name ?? ex}</Txt><Txt v="hudM">{v}</Txt></Row>)}
        </Card>
      ) : <Txt v="bodyS" color={colors.textTertiary}>Log a workout in Training and your personal records appear here.</Txt>}
    </>
  );
}

function Growth() {
  const s = useApp();
  const books = s.reading.filter((r) => r.status === 'done');
  const pages = s.reading.reduce((a, r) => a + r.pagesRead, 0);
  const focusH = Math.round(s.focus.reduce((a, f) => a + f.minutes, 0) / 6) / 10;
  const kept = s.habits.filter((h) => !isArchived(h)).map((h) => ({ h, cur: streakOf(h, s).count, best: bestStreakOf(h, s) })).sort((a, b) => b.best - a.best);
  const skills = s.proofs.filter((p) => p.area === 'skills' || p.area === 'mind');
  return (
    <>
      <Row gap={8}><StatBox v={String(books.length)} l="Books finished" /><StatBox v={String(pages)} l="Pages read" /><StatBox v={String(focusH)} l="Focus hours" /></Row>
      <Row gap={8}><StatBox v={String(Object.keys(s.achievements).length)} l="Achievements" /><StatBox v={String(Object.keys(s.skills).length)} l="Skill steps" /><StatBox v={String(skills.length)} l="Learning records" /></Row>
      {books.length > 0 && (
        <>
          <SectionHeader title="Books completed" />
          <Card style={{ gap: 6 }}>{books.map((b) => <Txt key={b.bookId} v="bodyM">{bookById(b.bookId)?.title ?? b.bookId}</Txt>)}</Card>
        </>
      )}
      <SectionHeader title="Habits maintained" />
      <Card style={{ gap: 8 }}>
        {kept.length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>Create a habit to start building a record.</Txt> : kept.slice(0, 6).map(({ h, cur, best }) => (
          <Pressable key={h.id} onPress={() => router.push(`/habit/${h.id}`)}><Row between><Txt v="bodyM" style={{ flex: 1 }} numberOfLines={1}>{h.title}</Txt><Txt v="bodyS" color={colors.textSecondary}>{cur} now · best {best}</Txt></Row></Pressable>
        ))}
      </Card>
      <SectionHeader title="Courses, skills & projects" action="Add" onAction={() => router.push('/proof/new?kind=note&area=skills' as never)} />
      {skills.length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>Finished a course, learned a skill, shipped a project? Record it — it’s part of your story.</Txt> : (
        <Card style={{ gap: 8 }}>{skills.slice(0, 8).map((p) => <Pressable key={p.id} onPress={() => router.push(`/proof/${p.id}` as never)}><Row between><Txt v="bodyM" numberOfLines={1} style={{ flex: 1 }}>{p.text?.split('\n')[0] || (p.kind === 'number' ? `${p.value} ${p.unit}` : 'Record')}</Txt><Txt v="caption" color={colors.textTertiary}>{prettyDate(p.date)}</Txt></Row></Pressable>)}</Card>
      )}
    </>
  );
}

function Letters() {
  const s = useApp();
  const today = dateKey();
  const list = [...s.letters].sort((a, b) => a.openOn.localeCompare(b.openOn));
  return (
    <>
      <Button label="Write a letter to future me" icon="pen" kind="secondary" onPress={() => router.push('/letters/new' as never)} />
      {list.length === 0 && <Txt v="bodyS" color={colors.textTertiary} center>Write to the person you’ll be in 30, 90 or 365 days. It stays sealed until then.</Txt>}
      {list.map((l) => {
        const ready = l.openOn <= today;
        return (
          <Pressable key={l.id} onPress={() => { tap(); router.push(`/letters/${l.id}` as never); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.xl, backgroundColor: ready && !l.openedAt ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: ready && !l.openedAt ? colors.accent : colors.glassBorder }}>
            <Icon name={l.openedAt ? 'note' : ready ? 'sparkles' : 'lock'} size={20} color={ready ? colors.accent : colors.textTertiary} />
            <View style={{ flex: 1 }}>
              <Txt v="bodyMStrong">{l.openedAt ? 'Opened letter' : ready ? 'A letter is waiting for you' : 'Sealed letter'}</Txt>
              <Txt v="caption" color={colors.textTertiary}>Written {prettyDate(l.writtenOn)} · {ready ? (l.openedAt ? 'read again' : 'ready to open') : `opens in ${daysBetween(today, l.openOn)} days`}</Txt>
            </View>
          </Pressable>
        );
      })}
    </>
  );
}
