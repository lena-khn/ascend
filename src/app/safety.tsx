import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Loading, SignedIn } from '@/components/social';
import { Button, Card, Input, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { appeal, fetchMyProfile, myModeration, useLoad, type ModerationItem } from '@/lib/social';
import { prettyDate } from '@/lib/dates';
import { colors } from '@/theme';

export const RULES = [
  ['Lift people up', 'No bullying, humiliation, body-shaming, slurs or hate. Disagree with ideas, not people.'],
  ['Keep it real', 'No fake progress, impersonation, bots or buying/selling accounts. Rankings count verified mission XP only.'],
  ['Stay safe', 'No medical, legal or financial advice presented as fact. No dangerous challenges, extreme diets or self-harm content. If someone is in danger, contact local emergency services.'],
  ['No spam or scams', 'No ads, referral links, crypto pitches, or asking for money, passwords or personal details.'],
  ['Respect privacy', 'Don’t share other people’s photos, chats or personal information without permission.'],
  ['Be appropriate', 'No sexual content. Members may be as young as 13.'],
];

/** Community rules, what happens on reports, and your restrictions/appeals. */
export default function Safety() {
  return (
    <Screen>
      <TopBar title="Safety & rules" />
      <SectionHeader title="Community rules" />
      <Card style={{ gap: 12 }}>
        {RULES.map(([t, b], i) => <View key={t} style={{ gap: 2 }}><Txt v="bodyMStrong">{i + 1}. {t}</Txt><Txt v="bodyS" color={colors.textSecondary}>{b}</Txt></View>)}
      </Card>
      <SectionHeader title="How moderation works" />
      <Card style={{ gap: 8 }}>
        <Txt v="bodyS" color={colors.textSecondary}>• Report anything by long-pressing a message or using ··· on a post or profile. Reports are private.</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>• When three different people report the same public post or message, it’s hidden until a moderator reviews it.</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>• Moderators can remove public content and mute (no public posting) or suspend (no social actions) accounts for a time.</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>• Moderators can’t read encrypted private chats. For those, they only see what the reporter chose to include.</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>• Automatic protection: rate limits, duplicate-message blocking, and links wait 24 hours for new accounts.</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>• You can appeal any decision below. A different moderator can review it.</Txt>
      </Card>
      <SignedIn>{(me) => <Mine me={me} />}</SignedIn>
    </Screen>
  );
}

function Mine({ me }: { me: string }) {
  const items = useLoad(myModeration, [me]);
  const prof = useLoad(fetchMyProfile, [me]);
  const [writing, setWriting] = useState<ModerationItem | null>(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  return (
    <>
      <SectionHeader title="Your account" />
      {items.loading ? <Loading /> : (items.data ?? []).length === 0 ? (
        <Card style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="check" size={18} color={colors.success} /><Txt v="bodyM" style={{ flex: 1 }}>Your account is in good standing.</Txt></Card>
      ) : (
        <View style={{ gap: 8 }}>
          {items.data!.map((m) => (
            <Card key={`${m.kind}-${m.id}`} accent={m.active && m.kind === 'restriction' ? colors.danger : undefined} style={{ gap: 6 }}>
              <Txt v="bodyMStrong">{m.detail}</Txt>
              <Txt v="caption" color={colors.textTertiary}>{prettyDate(m.created_at.slice(0, 10))}{m.kind === 'restriction' ? (m.active ? (m.until ? ` · until ${new Date(m.until).toLocaleString()}` : ' · until lifted') : ' · ended') : ''}{m.appeal_status ? ` · appeal ${m.appeal_status}` : ''}</Txt>
              {m.appeal_status !== 'open' && m.appeal_status !== 'accepted' && (m.active || m.kind === 'removal') && (
                writing?.id === m.id && writing.kind === m.kind ? (
                  <>
                    <Input label="Why should this be reconsidered?" value={text} onChangeText={setText} multiline />
                    <Button label="Send appeal" disabled={text.trim().length < 10} onPress={async () => { try { await appeal(m, text.trim()); setWriting(null); setText(''); setNote('Appeal sent.'); items.reload(); } catch (e) { setNote((e as Error).message); } }} />
                  </>
                ) : <Button label="Appeal" kind="secondary" onPress={() => setWriting(m)} />
              )}
            </Card>
          ))}
        </View>
      )}
      {note && <Txt v="bodyS" color={colors.textSecondary} center>{note}</Txt>}
      {(prof.data?.role === 'moderator' || prof.data?.role === 'admin') && (
        <Card onPress={() => router.push('/moderation' as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="shield" size={18} color={colors.accentLight} /><Row style={{ flex: 1 }}><Txt v="headingS">Moderator tools</Txt></Row><Icon name="chevR" size={14} color={colors.textTertiary} />
        </Card>
      )}
    </>
  );
}
