import { Image } from 'expo-image';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Signature } from '@/components/signature';
import { Row, Txt } from '@/components/ui';
import { addDays, dateKey, daysBetween, prettyDate } from '@/lib/dates';
import type { PromiseDoc, Proof, ProofArea } from '@/store/app';
import { colors, fonts, radius } from '@/theme';

export const DEFAULT_STATEMENT = 'I understand that becoming the person I want to be requires consistent effort, patience and discipline. I accept that I will have difficult days, but I will keep trying. I promise to respect my goals, take responsibility for my actions and never give up on improving myself.';

export const AREA_LABEL: Record<ProofArea, string> = { body: 'Body', mind: 'Mind', skills: 'Skills', other: 'Life' };
export const AREA_ICON: Record<ProofArea, 'dumbbell' | 'book' | 'bolt' | 'star'> = { body: 'dumbbell', mind: 'book', skills: 'bolt', other: 'star' };

/** Where the active promise stands: day N of M, whether it's time to renew. */
export function promiseStatus(p: PromiseDoc | undefined, today = dateKey()) {
  if (!p) return null;
  const day = Math.max(0, daysBetween(p.startDate, today) + 1);
  const ends = addDays(p.startDate, p.days - 1);
  const started = today >= p.startDate;
  const finished = day > p.days;
  const yearly = daysBetween(dateKey(new Date(p.signedAt)), today) >= 365;
  return { day: Math.min(day, p.days), total: p.days, ends, started, finished, renew: finished || yearly, progress: started ? Math.min(1, day / p.days) : 0 };
}

function Field({ label, text }: { label: string; text: string }) {
  if (!text.trim()) return null;
  return (
    <View style={{ gap: 4 }}>
      <Txt v="hudS" color={colors.textTertiary}>{label}</Txt>
      <Txt v="bodyM" color={colors.textPrimary} style={{ lineHeight: 22 }}>{text}</Txt>
    </View>
  );
}

/** A small glass stat tile. `width` sets how many fit per row (e.g. '31%', '48.5%'); default fills. */
export function StatBox({ v, l, width, size = 'hudL' }: { v: string; l: string; width?: `${number}%`; size?: 'hudL' | 'hudM' }) {
  return (
    <View style={[{ padding: 12, gap: 2, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }, width ? { width, flexGrow: 1 } : { flex: 1 }]}>
      <Txt v={size}>{v}</Txt>
      <Txt v="caption" color={colors.textTertiary}>{l}</Txt>
    </View>
  );
}

/** The promise as a document: warm, personal, signed. Not a legal contract. */
export function PromiseDocument({ p }: { p: PromiseDoc }) {
  const st = promiseStatus(p)!;
  return (
    <View style={{ borderRadius: radius.xxl, padding: 22, gap: 18, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Icon name="pen" size={22} color={colors.accentLight} />
        <Txt v="hudS" color={colors.accentLight} style={{ letterSpacing: 3 }}>A PROMISE TO MY FUTURE SELF</Txt>
        <Txt v="bodyS" color={colors.textTertiary}>{p.days} days · {prettyDate(p.startDate)} → {prettyDate(st.ends)}</Txt>
      </View>
      <Field label="WHERE I AM NOW" text={p.current} />
      <Field label="WHO I WANT TO BECOME" text={p.vision} />
      <Field label="WHY IT MATTERS" text={p.reasons} />
      {p.commitments.length > 0 && (
        <View style={{ gap: 6 }}>
          <Txt v="hudS" color={colors.textTertiary}>I COMMIT TO</Txt>
          {p.commitments.map((c) => (
            <Row key={c} gap={8} style={{ alignItems: 'flex-start' }}>
              <Icon name="check" size={14} color={colors.accentLight} strokeWidth={2.6} />
              <Txt v="bodyM" style={{ flex: 1 }}>{c}</Txt>
            </Row>
          ))}
        </View>
      )}
      <Field label="TO MY FUTURE SELF" text={p.message} />
      <Txt v="bodyM" color={colors.textSecondary} style={{ fontFamily: fonts.medium, fontStyle: 'italic', lineHeight: 22 }}>“{p.statement}”</Txt>
      <View style={{ gap: 2 }}>
        <Signature d={p.signature} />
        <View style={{ height: 1, backgroundColor: colors.borderStrong }} />
        <Row between>
          <Txt v="bodyMStrong">{p.name}</Txt>
          <Txt v="caption" color={colors.textTertiary}>Signed {new Date(p.signedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Txt>
        </Row>
      </View>
      <Txt v="caption" color={colors.textTertiary} center>A voluntary personal promise to myself. Not a legal agreement.</Txt>
    </View>
  );
}

/** Thumbnail for a proof: photo, video frame placeholder, or an icon for notes and numbers. */
export function ProofThumb({ proof, size = 64 }: { proof: Proof; size?: number }) {
  if (proof.kind === 'photo' && proof.uri) return <Image source={{ uri: proof.uri }} style={{ width: size, height: size, borderRadius: 12 }} contentFit="cover" />;
  const icon = proof.kind === 'video' ? 'play' : proof.kind === 'number' ? 'chart' : proof.kind === 'journal' ? 'lock' : 'note';
  return (
    <View style={{ width: size, height: size, borderRadius: 12, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.36} color={colors.textSecondary} />
    </View>
  );
}

export const MOODS = ['Low', 'Meh', 'Okay', 'Good', 'Great'];
