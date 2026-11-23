import { router } from 'expo-router';
import { View } from 'react-native';

import { ProgressBar } from '@/components/rpg';
import { Card, Chip, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { BOOKS, bookById, recommendBooks } from '@/data/books';
import { dateKey } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function Reading() {
  const s = useApp();
  const minor = s.assessment?.age === '13–17';
  // Lists saved by older versions could hold the same book twice; show each book once.
  const readingIds = new Set(s.reading.filter((r) => r.status === 'reading').map((r) => r.bookId));
  const first = (r: { bookId: string; status: string }, i: number, all: { bookId: string; status: string }[]) => all.findIndex((x) => x.bookId === r.bookId && (x.status === 'reading') === (r.status === 'reading')) === i;
  const recs = recommendBooks([...(s.assessment?.goals ?? []), ...(s.assessment?.reading.topics ?? [])], minor, 6).filter((b) => !s.reading.some((r) => r.bookId === b.id));
  const readToday = s.xp.some((e) => e.ref === `read:${dateKey()}`) || s.habits.some((h) => h.mission === 'read' && (s.completions[h.id] ?? []).includes(dateKey()));
  const current = s.reading.filter((r, i, all) => r.status === 'reading' && first(r, i, all));
  return (
    <Screen>
      <TopBar title="Reading & learning" />
      <Card accent={readToday ? undefined : colors.accent}>
        <Row between><Txt v="headingS">{readToday ? 'You read today ✓' : 'Today’s reading'}</Txt><Txt v="hudS" color={colors.textSecondary}>{s.reading.filter((r) => r.status === 'done').length} BOOKS DONE</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Open a book below and log your pages. Short daily sessions beat occasional long ones.</Txt>
      </Card>
      {current.length > 0 && <SectionHeader title="Reading now" />}
      {current.map((r) => {
        const b = bookById(r.bookId);
        if (!b) return null;
        return (
          <Card key={r.bookId} onPress={() => router.push(`/book/${b.id}` as never)}>
            <Txt v="headingS">{b.title}</Txt>
            <Txt v="bodyS" color={colors.textTertiary}>{b.author} · {r.pagesRead}/{b.pages} pages</Txt>
            <ProgressBar progress={r.pagesRead / b.pages} height={6} />
          </Card>
        );
      })}
      <SectionHeader title="Picked for your goals" />
      <View style={{ gap: 8 }}>
        {(recs.length ? recs : BOOKS.slice(0, 4)).map((b) => (
          <Card key={b.id} onPress={() => router.push(`/book/${b.id}` as never)}>
            <Txt v="headingS">{b.title}</Txt>
            <Txt v="bodyS" color={colors.textTertiary}>{b.author} · ~{Math.round(b.pages / 30)} h read</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>{b.why}</Txt>
          </Card>
        ))}
      </View>
      <SectionHeader title="My list" />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {s.reading.filter((r, i, all) => r.status !== 'reading' && !readingIds.has(r.bookId) && first(r, i, all)).map((r) => <Chip key={r.bookId} label={`${r.status === 'done' ? '✓ ' : ''}${bookById(r.bookId)?.title ?? r.bookId}`} onPress={() => router.push(`/book/${r.bookId}` as never)} />)}
      </Row>
      <Txt v="caption" color={colors.textTertiary} center>For spiritual reading, your tradition’s own texts are in Spiritual growth.</Txt>
    </Screen>
  );
}
