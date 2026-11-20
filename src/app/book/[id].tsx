import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ProgressBar } from '@/components/rpg';
import { Button, Card, Chip, Empty, Input, Pill, Row, Screen, TopBar, Txt } from '@/components/ui';
import { bookById } from '@/data/books';
import { goalName } from '@/lib/plan';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function BookDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const b = bookById(id ?? '');
  const [pages, setPages] = useState(10);
  const [note, setNote] = useState('');
  if (!b) return <Screen><TopBar /><Empty icon="book" title="Book not found" body="Pick one from Reading." /></Screen>;
  const item = s.reading.find((r) => r.bookId === b.id);
  const matches = b.goals.filter((g) => s.assessment?.goals.includes(g));
  const difficulty = b.pages > 400 || b.id === 'fastslow' ? 'CHALLENGING' : b.pages > 300 ? 'MEDIUM' : 'EASY';

  return (
    <Screen footer={!item ? <Button label="Add to my list" onPress={() => s.addBook(b.id, 'reading')} /> : item.status === 'done' ? undefined : <Button label={`Log ${pages} pages`} onPress={() => s.logPages(b.id, pages, b.pages)} />}>
      <TopBar title="" />
      <Txt v="displayM">{b.title}</Txt>
      <Txt v="bodyM" color={colors.textSecondary}>{b.author}</Txt>
      <Row gap={6}><Pill label={difficulty} /><Pill label={`~${Math.round(b.pages / 30)} H`} /><Pill label={`${b.pages} PAGES`} /></Row>
      <Card style={{ gap: 6 }}>
        <Txt v="hudS" color={colors.accentLight}>WHY THIS BOOK</Txt>
        <Txt v="bodyM">{b.why}{matches.length ? ` It matches your goals: ${matches.map(goalName).join(', ').toLowerCase()}.` : ''}</Txt>
        <Txt v="hudS" color={colors.accentLight}>WHAT YOU’LL LEARN</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>{b.learn}</Txt>
        <Txt v="hudS" color={colors.accentLight}>WHERE TO START</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>{b.start}</Txt>
      </Card>
      {item && (
        <Card>
          <Row between><Txt v="headingS">{item.status === 'done' ? 'Finished ✓' : 'Progress'}</Txt><Txt v="hudS" color={colors.textSecondary}>{item.pagesRead}/{b.pages}</Txt></Row>
          <ProgressBar progress={item.pagesRead / b.pages} />
          {item.status !== 'done' && <Row gap={8}>{[5, 10, 20, 30].map((n) => <Chip key={n} label={`${n} pages`} selected={pages === n} onPress={() => setPages(n)} />)}</Row>}
          <Txt v="caption" color={colors.textTertiary}>Reading earns XP once a day. Finishing a book is a +50 XP milestone.</Txt>
        </Card>
      )}
      {item && (
        <>
          <Input label="Notes and highlights" value={note} onChangeText={setNote} multiline placeholder="One idea I want to remember…" />
          <Button label="Save note" kind="secondary" disabled={!note.trim()} onPress={() => { s.addNote(b.id, note.trim()); setNote(''); }} />
          <View style={{ gap: 6 }}>{item.notes.map((n, i) => <Card key={i} style={{ paddingVertical: 10 }}><Txt v="bodyS" color={colors.textSecondary}>{n}</Txt></Card>)}</View>
        </>
      )}
    </Screen>
  );
}
