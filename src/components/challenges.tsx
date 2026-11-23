import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Card, Row, tap, Txt } from '@/components/ui';
import { categoryLabel, join, type ChallengeCard, type Group, type History } from '@/lib/challenges';
import { prettyDate } from '@/lib/dates';
import { colors, radius } from '@/theme';

const dayKey = () => new Date().toISOString().slice(0, 10);
export function statusOf(starts: string, ends: string) {
  const t = dayKey();
  return t < starts ? 'Starts ' + prettyDate(starts) : t > ends ? 'Ended' : 'Live';
}

/** A challenge in lists: what it is, how long, who's in, today's activity, reward, and a Join button. */
export function ChallengeCardView({ c, onJoined }: { c: ChallengeCard; onJoined?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const st = statusOf(c.starts, c.ends);
  return (
    <Card onPress={() => router.push(`/event/${c.id}` as never)} style={{ gap: 8 }}>
      <Row between>
        <Txt v="caption" color={st === 'Live' ? colors.accentLight : colors.textTertiary}>{st} · {c.days} days · {categoryLabel(c.category)}{c.kind !== 'solo' ? ' · Teams' : ''}</Txt>
        {c.official ? <Txt v="caption" color={colors.textTertiary}>Official</Txt> : c.visibility !== 'public' ? <Icon name="lock" size={12} color={colors.textTertiary} /> : null}
      </Row>
      <Txt v="headingM">{c.title}</Txt>
      {!!c.description && <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{c.description}</Txt>}
      <Row between>
        <Row gap={12}>
          <Row gap={4}><Icon name="users" size={13} color={colors.textTertiary} /><Txt v="caption" color={colors.textTertiary}>{c.participants}</Txt></Row>
          {c.active_today > 0 && <Row gap={4}><Icon name="check" size={13} color={colors.success} /><Txt v="caption" color={colors.textTertiary}>{c.active_today} today</Txt></Row>}
          {c.friends_in > 0 && <Txt v="caption" color={colors.textTertiary}>{c.friends_in} friend{c.friends_in > 1 ? 's' : ''}</Txt>}
          {c.xp_reward > 0 && <Row gap={4}><Icon name="bolt" size={13} color={colors.textTertiary} /><Txt v="caption" color={colors.textTertiary}>up to {c.xp_reward} XP</Txt></Row>}
        </Row>
        {c.joined ? <Txt v="caption" color={colors.accentLight}>Joined</Txt> : st !== 'Ended' && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Join ${c.title}`} disabled={busy} hitSlop={6}
            onPress={async () => { tap(); setBusy(true); setErr(null); try { await join(c.id, true); onJoined?.(); } catch (e) { setErr((e as Error).message); } setBusy(false); }}
            style={{ paddingHorizontal: 14, height: 32, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' }}>
            <Txt v="bodyS" color={colors.textOnAccent}>{busy ? 'Joining…' : 'Join'}</Txt>
          </Pressable>
        )}
      </Row>
      {!c.official && c.creator_name && <Txt v="caption" color={colors.textTertiary}>Created by {c.creator_name}</Txt>}
      {err && <Txt v="caption" color={colors.danger}>{err}</Txt>}
    </Card>
  );
}

/** A challenge from your history, with progress. */
export function HistoryCard({ h }: { h: History }) {
  const label = { active: 'Active', upcoming: 'Upcoming', completed: 'Completed', ended: 'Ended', left: 'Left', cancelled: 'Cancelled' }[h.state];
  return (
    <Card onPress={() => router.push(`/event/${h.id}` as never)} style={{ gap: 8 }}>
      <Row between><Txt v="caption" color={h.state === 'completed' ? colors.success : colors.textTertiary}>{label} · {categoryLabel(h.category)}</Txt>{h.mine && <Txt v="caption" color={colors.textTertiary}>Your challenge</Txt>}</Row>
      <Txt v="headingS">{h.title}</Txt>
      <ProgressBar progress={Math.min(1, h.done / Math.max(1, h.required))} height={6} />
      <Txt v="caption" color={colors.textTertiary}>{h.done} of {h.required} · streak {h.streak} · best {h.best}{h.awards ? ` · ${h.awards} reward${h.awards > 1 ? 's' : ''}` : ''}{h.xp ? ` · ${h.xp} XP` : ''}</Txt>
    </Card>
  );
}

/** The shared streak, shown prominently on challenge pages and the community home. */
export function SharedStreak({ g, title, rule }: { g: Group; title: string; rule: string }) {
  const toFinal = Math.max(0, g.periods_total - g.period_no);
  return (
    <View style={{ padding: 16, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.bgSurface, gap: 10 }}>
      <Txt v="caption" color={colors.textTertiary}>{title}</Txt>
      <Row gap={12} style={{ alignItems: 'flex-end' }}>
        <Icon name="flame" size={30} color={g.current > 0 ? colors.accent : colors.textTertiary} />
        <Txt v="displayM">{g.current} day{g.current === 1 ? '' : 's'}</Txt>
        <Txt v="bodyS" color={colors.textTertiary} style={{ paddingBottom: 4 }}>best {g.best}</Txt>
      </Row>
      <Txt v="bodyM">Day {Math.min(g.period_no, g.periods_total)} of {g.periods_total}</Txt>
      <ProgressBar progress={g.needed_now ? Math.min(1, g.done_now / g.needed_now) : 0} height={8} />
      <Txt v="bodyS" color={colors.textSecondary}>{g.done_now} of {g.members} members done today · {g.needed_now} needed</Txt>
      <Txt v="caption" color={colors.textTertiary}>{rule}{g.next_milestone ? ` · next milestone: ${g.next_milestone} days` : ''}{toFinal ? ` · ${toFinal} days to the finish` : ''} · {g.success_days} successful days so far</Txt>
    </View>
  );
}
