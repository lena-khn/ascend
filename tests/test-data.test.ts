// The one-off clean-up (src/lib/test-data.ts) removes only the made-up profile and keeps real progress.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';

registerHooks({ resolve: (spec, ctx, next) => next(spec.startsWith('@/') ? new URL(`../src/${spec.slice(2)}.ts`, import.meta.url).href : spec, ctx) });
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const { removeTestData }: Any = await import('../src/lib/test-data.ts');
const { addDays, dateKey }: Any = await import('../src/lib/dates.ts');

const day = (n: number) => addDays(dateKey(), n);
const ALL = [0, 1, 2, 3, 4, 5, 6];
/** The same profile the design test made, word for word, as if it was made `ago` days ago. */
function madeUp(ago = 8) {
  const t = Date.now() - (40 + ago) * 864e5;
  const c1: string[] = [], c2: string[] = [];
  for (let d = -30; d <= 0; d++) { if (d % 5 !== 0 || d === 0) c1.push(day(d - ago)); if (d > -4 || d % 3 === 0) c2.push(day(d - ago)); }
  return {
    profile: { name: 'Me', onboarded: true, joinedAt: t },
    habits: [
      { id: 'h1', title: 'Push-ups', pillar: 'body', icon: 'dumbbell', difficulty: 'easy', days: ALL, time: '07:00', kind: 'build', createdAt: t },
      { id: 'h2', title: 'Read 5 pages', pillar: 'mind', icon: 'book', difficulty: 'easy', days: ALL, time: '20:00', kind: 'build', createdAt: t },
      { id: 'h3', title: 'Make a promise to your future self and keep a very long habit title', pillar: 'discipline', icon: 'shield', difficulty: 'easy', days: ALL, time: '21:00', kind: 'build', createdAt: t },
    ],
    completions: { h1: c1, h2: c2 } as Record<string, string[]>,
    xp: [{ id: 'x1', at: Date.now(), date: day(-ago), amount: 50, label: 'Push-ups', source: 'habit', stat: null }] as Any[],
    achievements: { 'first-step': t } as Record<string, number>, bestStreak: 4,
    completedAt: {} as Record<string, number>, habitLogs: {}, routines: [] as Any[], skipped: {}, frozen: {}, freezeBank: 0, freezeLog: [] as string[], recovered: [], paused: [], inbox: [] as Any[],
  };
}
const tick = (s: Any, id: string, n: number, amount = 10) => {
  (s.completions[id] ??= []).push(day(n)); s.completedAt[`${id}:${day(n)}`] = Date.now() + n * 864e5;
  s.xp.push({ id: `real-${id}${n}`, at: 1, date: day(n), amount, label: id, source: 'habit', ref: `habit:${id}:${day(n)}` });
};
const mine = (id = 'k3j9x2abmi1q0z') => ({ id, title: 'Gym', pillar: 'body', icon: 'dumbbell', difficulty: 'hard', days: ALL, time: '18:00', kind: 'build', createdAt: Date.now() - 6 * 864e5 });

describe('removing the made-up test profile', () => {
  test('untouched made-up profile: everything made up goes', () => {
    const r = removeTestData(madeUp());
    assert.deepEqual([r.habits, r.completions, r.xp, r.achievements, r.bestStreak], [[], {}, [], {}, 0]);
    assert.equal(r.profile.name, 'Me');
    assert.equal(r.profile.onboarded, true);
  });

  test('own habits, ticks, XP and streak stay exactly as they were', () => {
    const s: Any = madeUp(); const h = mine();
    s.habits.push(h); for (const n of [-3, -2, -1]) tick(s, h.id, n, 30);
    Object.assign(s.achievements, { 'streak-3': 5, 'habit-30': 5, 'month-strong': 5, 'first-habit': 5, 'the-promise': 5 });
    s.bestStreak = 30; s.routines = [{ id: 'r', habitIds: ['h1', h.id] }];
    s.tasks = [{ id: 't' }]; s.letters = ['dear me'];
    const r = removeTestData(s);
    assert.deepEqual(r.habits, [h]);
    assert.deepEqual(r.completions, { [h.id]: [day(-3), day(-2), day(-1)] });
    assert.equal(r.xp.reduce((a: number, e: Any) => a + e.amount, 0), 90);
    assert.equal(r.bestStreak, 3);
    assert.deepEqual(Object.keys(r.achievements).sort(), ['first-habit', 'first-step', 'streak-3', 'the-promise']);
    assert.deepEqual(r.routines[0].habitIds, [h.id]);
    assert.deepEqual([r.tasks, r.letters], [[{ id: 't' }], ['dear me']]);
  });

  test('a made-up habit the person really ticked keeps only those days', () => {
    const s: Any = madeUp(); tick(s, 'h1', -2); tick(s, 'h1', -1); tick(s, 'h3', -1);
    s.xp.push({ id: 'b', date: day(-1), amount: 25, source: 'streak', ref: `streak:h1:7:${day(-12)}` });
    s.freezeLog = [`h1:7:${day(-12)}`]; s.freezeBank = 1;
    const r = removeTestData(s);
    assert.deepEqual(r.completions, { h1: [day(-2), day(-1)], h3: [day(-1)] });
    assert.deepEqual(r.habits.map((h: Any) => [h.id, !!h.archivedAt]), [['h1', false], ['h3', true]]);
    assert.equal(dateKey(new Date(r.habits[0].createdAt)), day(-2));
    assert.equal(r.xp.reduce((a: number, e: Any) => a + e.amount, 0), 30);
    assert.deepEqual([r.freezeBank, r.freezeLog, r.bestStreak], [0, [], 2]);
  });

  test('running it again changes nothing', () => {
    const s: Any = madeUp(); tick(s, 'h3', -1);
    const once = removeTestData(s);
    assert.equal(removeTestData(once), once);
  });

  test('nobody else is touched, even with a similar habit name', () => {
    const s: Any = madeUp(); s.habits.pop();
    assert.equal(removeTestData(s), s);
    const other: Any = { habits: [{ ...mine(), title: 'Push-ups' }], completions: { a: ['2026-01-01'] } };
    assert.equal(removeTestData(other), other);
    const empty = {}; assert.equal(removeTestData(empty), empty);
  });
});
