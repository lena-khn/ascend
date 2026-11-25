// Unit tests for Break Bad Habits logic. Run: npm test
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  bestRun, canMark, challengeProgress, cleanDays, coachPlan, currentRun, EMPTY_BREAKS, nextAction, nextMilestone, patterns, rankedReplacements, setbackMessage, timeBucket,
  type BadHabit, type BreakState, type DayMark, type UrgeLog,
} from '../src/lib/break-core.ts';
import { addDays } from '../src/lib/dates.ts';
import {
  applySetback, allMilestones, DAY, dueMilestones, editStart, encouragement, EMPTY_QUIT, HOUR, longestMs, milestoneLabel, moneySaved, mostRelevant,
  newTimer, parts, planQuitNotifications, progress, quitText, quitXpRef, setbackSupport, totalFreeMs, usageAvoided, type QuitState, type QuitTimer,
} from '../src/lib/quit-core.ts';

const today = '2026-11-25';
const d = (n: number) => addDays(today, n);
const habit = (over: Partial<BadHabit> = {}): BadHabit => ({ id: 'h1', title: 'Scrolling in bed', preset: 'scrolling', icon: 'phoneoff', goal: 'reduce', limit: '30 minutes a day', replacements: ['Read 10 pages'], startDate: d(-30), createdAt: 0, ...over });
const marksOf = (spec: Record<number, DayMark>) => Object.fromEntries(Object.entries(spec).map(([k, v]) => [d(Number(k)), v]));
const at = (day: string, hour: number) => new Date(`${day}T${String(hour).padStart(2, '0')}:15:00`).getTime();
let n = 0;
const log = (over: Partial<UrgeLog> = {}): UrgeLog => ({ id: `l${n++}`, habitId: 'h1', at: at(today, 23), date: today, kind: 'urge', trigger: { emotions: [] }, ...over });
const state = (over: Partial<BreakState> = {}): BreakState => ({ ...EMPTY_BREAKS, habits: [habit()], ...over });

describe('days and runs', () => {
  test('only today or yesterday can be recorded, never before the habit started', () => {
    assert.ok(canMark(habit(), today, today));
    assert.ok(canMark(habit(), d(-1), today));
    assert.ok(!canMark(habit(), d(-2), today));
    assert.ok(!canMark(habit(), d(1), today));
    assert.ok(!canMark(habit({ startDate: today }), d(-1), today));
  });
  test('current run counts recorded clean days, today optional', () => {
    assert.equal(currentRun(marksOf({ [-1]: 'clean', [-2]: 'clean', [-3]: 'setback' }), today), 2);
    assert.equal(currentRun(marksOf({ 0: 'clean', [-1]: 'clean' }), today), 2);
    assert.equal(currentRun(marksOf({ 0: 'setback', [-1]: 'clean' }), today), 0);
    // Unrecorded days are not successes: hiding a day breaks the run instead of extending it.
    assert.equal(currentRun(marksOf({ [-1]: 'clean', [-3]: 'clean' }), today), 1);
  });
  test('best run and totals survive setbacks', () => {
    const m = marksOf({ [-10]: 'clean', [-9]: 'clean', [-8]: 'clean', [-7]: 'setback', [-1]: 'clean' });
    assert.equal(bestRun(m), 3);
    assert.equal(cleanDays(m), 4);
    assert.equal(currentRun(m, today), 1);
  });
  test('next milestone', () => {
    assert.equal(nextMilestone(0), 3);
    assert.equal(nextMilestone(7), 14);
    assert.equal(nextMilestone(400), null);
  });
});

describe('challenges', () => {
  test('progress counts clean days since the start and is kept after a setback', () => {
    const m = marksOf({ [-5]: 'clean', [-4]: 'clean', [-3]: 'setback', [-2]: 'clean', [-1]: 'clean', [-9]: 'clean' });
    assert.deepEqual(challengeProgress({ startDate: d(-5), days: 7 }, m), { done: 4, total: 7, complete: false });
    assert.equal(challengeProgress({ startDate: d(-5), days: 4 }, m).complete, true);
  });
});

describe('triggers and patterns', () => {
  test('time buckets', () => {
    assert.equal(timeBucket(at(today, 8)), 'morning');
    assert.equal(timeBucket(at(today, 14)), 'afternoon');
    assert.equal(timeBucket(at(today, 19)), 'evening');
    assert.equal(timeBucket(at(today, 23)), 'late night');
    assert.equal(timeBucket(at(today, 2)), 'late night');
  });
  test('needs a few records before it claims a pattern', () => {
    assert.deepEqual(patterns([log({ trigger: { emotions: ['Bored'] } })]).insights, []);
  });
  test('finds the recurring time, feeling, place and what helped', () => {
    const logs = [
      log({ trigger: { emotions: ['Bored'], place: 'In bed' }, outcome: 'resisted', replacement: 'Read 10 pages', minutes: 5 }),
      log({ trigger: { emotions: ['Bored', 'Tired'], place: 'In bed' }, outcome: 'resisted', replacement: 'Read 10 pages', minutes: 5 }),
      log({ trigger: { emotions: ['Stressed'], place: 'In bed' }, kind: 'setback' }),
      log({ at: at(today, 9), trigger: { emotions: ['Bored'] }, outcome: 'gave_in' }),
    ];
    const p = patterns(logs);
    assert.equal(p.time?.value, 'late night');
    assert.equal(p.emotion?.value, 'Bored');
    assert.equal(p.place?.value, 'In bed');
    assert.equal(p.helped?.value, 'Read 10 pages');
    assert.ok(p.insights.some((x) => x.includes('late night')));
    assert.ok(p.insights.some((x) => x.includes('Read 10 pages')));
    assert.ok(p.insights.some((x) => x.includes('2 of 3 urges')));
  });
});

describe('coach', () => {
  test('replacements that worked come first', () => {
    const r = rankedReplacements(habit(), [log({ outcome: 'resisted', replacement: 'Take a 10-minute walk' })]);
    assert.equal(r[0], 'Take a 10-minute walk');
    assert.ok(r.includes('Read 10 pages'));
    assert.equal(new Set(r).size, r.length);
  });
  test('phases adapt to progress', () => {
    assert.equal(coachPlan(habit(), state(), today).phase, 'start');
    assert.equal(coachPlan(habit(), state({ marks: { h1: marksOf({ [-1]: 'setback' }) } }), today).phase, 'comeback');
    const strong = state({ marks: { h1: marksOf(Object.fromEntries(Array.from({ length: 15 }, (_, i) => [-i, 'clean' as DayMark]))) } });
    const p = coachPlan(habit(), strong, today);
    assert.equal(p.phase, 'strong');
    assert.match(p.adjust ?? '', /15 days in control/);
  });
  test('suggests an easier goal after repeated setbacks, never blame', () => {
    const p = coachPlan(habit({ goal: 'stop' }), state({ marks: { h1: marksOf({ [-1]: 'setback', [-3]: 'setback', [-5]: 'setback' }) } }), today);
    assert.match(p.adjust ?? '', /reduce/);
    assert.match(p.adjust ?? '', /not that you are/);
  });
  test('uses the user’s recurring feeling and limit in the plan', () => {
    const logs = [log({ trigger: { emotions: ['Stressed'] } }), log({ trigger: { emotions: ['Stressed'] } }), log({ trigger: { emotions: ['Stressed'] } })];
    const p = coachPlan(habit(), state({ logs }), today);
    assert.ok(p.steps.some((x) => x.includes('stressed')));
    assert.ok(p.steps.some((x) => x.includes('30 minutes a day')));
    assert.ok(p.steps.length <= 4);
  });
  test('setback message keeps history, names the trigger, offers a next step', () => {
    const st = state({ marks: { h1: marksOf({ [-3]: 'clean', [-2]: 'clean', [-1]: 'setback' }) } });
    const m = setbackMessage(habit(), st, { trigger: { emotions: ['Lonely'] } }, today);
    assert.match(m.lines[0], /2 successful days/);
    assert.match(m.lines[1], /lonely/);
    const all = [...m.lines, m.nextStep].join(' ').toLowerCase();
    for (const bad of ['fail', 'weak', 'worthless', 'shame', 'lost your streak']) assert.ok(!all.includes(bad), bad);
  });
  test('setback message mentions an active challenge and the restart choice', () => {
    const st = state({ challenges: [{ id: 'c1', habitId: 'h1', title: '7 Days Without Excessive Scrolling', days: 7, startDate: d(-3), attempts: [] }], marks: { h1: marksOf({ [-2]: 'clean' }) } });
    assert.match(setbackMessage(habit(), st, { trigger: { emotions: [] } }, today).nextStep, /keeps its 1 day.*restart/i);
  });
  test('next action asks to add, then to check in', () => {
    assert.equal(nextAction(EMPTY_BREAKS, today, 10).kind, 'add');
    assert.equal(nextAction(state(), today, 10).kind, 'checkin'); // yesterday not recorded
    assert.equal(nextAction(state({ marks: { h1: marksOf({ [-1]: 'clean' }) } }), today, 20).kind, 'checkin');
    assert.equal(nextAction(state({ marks: { h1: marksOf({ [-1]: 'clean' }) } }), today, 10).kind, 'plan');
  });
});

// ---- Quit Counter (src/lib/quit-core.ts) ------------------------------------------------------
const T0 = Date.UTC(2026, 10, 1, 12, 0, 0); // a fixed UTC instant
const timer = (over: Partial<QuitTimer> = {}, startAgo = 0, now = T0): QuitTimer => ({ ...newTimer({ id: 'q1', category: 'alcohol', title: 'Alcohol', goal: 'quit', startedAt: now - startAgo, now: now - startAgo }), ...over });
const setback = (id: string, at: number) => ({ id, habitId: 'q1', at, date: '', kind: 'setback' as const, trigger: { emotions: [] } });

describe('quit timer time', () => {
  test('days : hours : minutes : seconds come from the saved start and now only', () => {
    const p = parts(T0, T0 + 12 * DAY + 3 * HOUR + 4 * 60_000 + 5_000);
    assert.deepEqual([p.days, p.hours, p.minutes, p.seconds], [12, 3, 4, 5]);
  });
  test('a clock set before the start shows zero, never negative', () => {
    assert.deepEqual(parts(T0, T0 - 5 * HOUR), { ms: 0, days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
  test('the same instants give the same result in any time zone (epoch maths only)', () => {
    const p = parts(Date.parse('2026-03-29T00:30:00Z'), Date.parse('2026-03-30T00:30:00Z')); // a DST night in Europe
    assert.equal(p.days, 1);
    assert.equal(p.hours, 0);
  });
  test('editing the start never goes into the future or before an earlier period', () => {
    const t = timer({ periods: [{ start: T0 - 20 * DAY, end: T0 - 10 * DAY }], startedAt: T0 - 5 * DAY });
    assert.equal(editStart(t, T0 + DAY, T0).startedAt, T0);
    assert.equal(editStart(t, T0 - 15 * DAY, T0).startedAt, T0 - 10 * DAY);
  });
});

describe('quit milestones', () => {
  test('standard milestones plus custom ones, sorted, no duplicates', () => {
    const t = timer({ customMilestones: [48, 168, 500] });
    assert.deepEqual(allMilestones(t).slice(0, 5), [24, 48, 72, 168, 336]);
    assert.ok(allMilestones(t).includes(500));
    assert.equal(milestoneLabel(24), '24 hours');
    assert.equal(milestoneLabel(72), '3 days');
    assert.equal(milestoneLabel(8760), '1 year');
  });
  test('due milestones: reached and not recorded; custom ones earn no XP', () => {
    const t = timer({ customMilestones: [48] }, 3 * DAY + HOUR);
    const due = dueMilestones(t, T0);
    assert.deepEqual(due.map((d) => d.hours), [24, 48, 72]);
    assert.deepEqual(due.map((d) => d.xp), [10, 0, 15]);
    assert.deepEqual(dueMilestones({ ...t, milestones: { 24: T0, 48: T0, 72: T0 } }, T0), []);
  });
  test('a restart after a setback never re-records or re-pays a milestone', () => {
    let t = timer({}, 8 * DAY);
    t = { ...t, milestones: Object.fromEntries(dueMilestones(t, T0).map((d) => [d.hours, d.at])) };
    t = applySetback(t, setback('s1', T0), true, T0);
    assert.deepEqual(dueMilestones(t, T0 + 8 * DAY), []); // 24h, 3d, 7d reached again: already recorded
    assert.deepEqual(dueMilestones(t, T0 + 15 * DAY).map((d) => d.hours), [336]);
  });
  test('backdated time earns badges, not XP', () => {
    const t = newTimer({ id: 'q2', category: 'cigarettes', title: 'Cigarettes', goal: 'quit', startedAt: T0 - 40 * DAY, now: T0 });
    const due = dueMilestones(t, T0);
    assert.equal(due.length, 5); // 24h … 30d
    assert.ok(due.every((d) => d.xp === 0));
    assert.equal(dueMilestones(t, T0 + 21 * DAY).find((d) => d.hours === 1440)?.xp, 75); // 60 days, reached while tracked
  });
  test('moving the start earlier stops XP for the moved-past milestones', () => {
    const t = editStart(timer({}, HOUR), T0 - 10 * DAY, T0);
    assert.ok(dueMilestones(t, T0).every((d) => d.xp === 0));
  });
  test('XP refs never name what is being quit', () => {
    assert.equal(quitXpRef({ category: 'alcohol' }, 168), 'quit:c1:168');
    assert.match(quitXpRef({ category: 'drugs' }, 24), /^quit:[a-z0-9]{1,12}:[0-9]{1,6}$/);
  });
  test('progress towards the next milestone', () => {
    const p = progress(timer({}, 48 * HOUR), T0);
    assert.equal(p.prev, 24);
    assert.equal(p.next, 72);
    assert.equal(p.fraction, 0.5);
  });
});

describe('quit setbacks', () => {
  test('restart keeps the earlier period and the longest one', () => {
    const t = applySetback(timer({}, 10 * DAY), setback('s', T0), true, T0);
    assert.equal(t.periods.length, 1);
    assert.equal(t.startedAt, T0);
    assert.equal(longestMs(t, T0 + DAY), 10 * DAY);
    assert.equal(totalFreeMs(t, T0 + DAY), 11 * DAY);
    assert.equal(t.logs[0].restarted, true);
  });
  test('without restart only the setback is recorded', () => {
    const t0 = timer({}, 10 * DAY);
    const t = applySetback(t0, setback('s', T0), false, T0);
    assert.equal(t.startedAt, t0.startedAt);
    assert.equal(t.logs.length, 1);
  });
  test('a setback can’t be dated in the future', () => {
    assert.equal(applySetback(timer({}, DAY), setback('s', T0 + 5 * DAY), true, T0).startedAt, T0);
  });
  test('support after a setback: keeps what counts, names the trigger, gives a step, never shames', () => {
    const t = { ...timer({}, 9 * DAY), milestones: { 24: T0, 72: T0, 168: T0 } };
    const m = setbackSupport(t, { emotions: ['Lonely'] }, T0);
    assert.match(m.lines[0], /3 milestones/);
    assert.match(m.lines[1], /lonely/);
    assert.match(m.nextStep, /practical step/);
    const all = [...m.lines, m.nextStep, encouragement(t, T0)].join(' ').toLowerCase();
    for (const bad of ['fail', 'weak', 'worthless', 'shame', 'ruined', 'from zero']) assert.ok(!all.includes(bad), bad);
  });
});

describe('quit money and usage', () => {
  test('money and usage are estimates over all free time, only for quit goals', () => {
    const t = { ...timer({}, 10 * DAY), money: { amount: 70, per: 'week' as const, currency: 'EUR' }, usage: { amount: 10, per: 'day' as const, unit: 'cigarettes' } };
    assert.equal(moneySaved(t, T0), 100);
    assert.equal(usageAvoided(t, T0), 100);
    assert.equal(moneySaved({ ...t, goal: 'reduce' }, T0), null);
    assert.equal(moneySaved(timer(), T0), null);
  });
});

describe('quit notifications', () => {
  const st = (over: Partial<QuitState> = {}, t: QuitTimer = timer({}, 20 * HOUR)): QuitState => ({ ...EMPTY_QUIT, timers: [t], ...over });
  const inQuiet = (at: number) => { const d = new Date(at); const m = d.getHours() * 60 + d.getMinutes(); return m >= 22 * 60 + 30 || m < 7 * 60; };
  test('milestones are planned from the saved start, once', () => {
    const ms = planQuitNotifications(st(), T0).filter((p) => p.kind === 'milestone');
    assert.equal(ms[0].key, 'quit-ms:q1:24');
    assert.ok(ms.every((p) => p.at > T0));
    const recorded = st({}, { ...timer({}, 20 * HOUR), milestones: { 24: T0 } });
    assert.ok(!planQuitNotifications(recorded, T0).some((p) => p.key === 'quit-ms:q1:24'));
  });
  test('private wording (the default) never names the habit', () => {
    for (const p of planQuitNotifications(st({ notif: { ...EMPTY_QUIT.notif, progress: true, evening: true, cravings: true, cravingTimes: ['17:30'] } }), T0)) {
      assert.ok(!`${p.title} ${p.body}`.toLowerCase().includes('alcohol'), p.key);
    }
    assert.match(quitText(timer(), 'milestone', false, { hours: 168 }).title, /alcohol/);
  });
  test('master switch, pause and quiet hours are respected', () => {
    assert.deepEqual(planQuitNotifications(st({ notif: { ...EMPTY_QUIT.notif, on: false } }), T0), []);
    assert.ok(planQuitNotifications(st({ notif: { ...EMPTY_QUIT.notif, pausedUntil: T0 + 3 * DAY } }), T0).every((p) => p.at >= T0 + 3 * DAY));
    for (const p of planQuitNotifications(st(), T0)) assert.ok(!inQuiet(p.at), p.key);
  });
  test('craving reminders open the urge tool; follow-ups only after a recorded setback', () => {
    const c = planQuitNotifications(st({ notif: { ...EMPTY_QUIT.notif, cravings: true, cravingTimes: ['17:30'] } }), T0).filter((p) => p.kind === 'craving');
    assert.ok(c.length >= 1);
    assert.ok(c.every((p) => p.craving && p.href.startsWith('/break/urge?quit=q1')));
    assert.ok(!planQuitNotifications(st(), T0).some((p) => p.kind === 'followup'));
    const sb = applySetback(timer({}, 3 * DAY), setback('sb1', T0 - HOUR), true, T0);
    assert.ok(planQuitNotifications(st({}, sb), T0).some((p) => p.key === 'quit-follow:sb1'));
  });
  test('the Home card picks an uncelebrated milestone first', () => {
    const a = timer({ id: 'a' }, 2 * HOUR);
    const b = { ...timer({ id: 'b' }, 30 * DAY), milestones: { 24: T0 }, seen: [] };
    assert.equal(mostRelevant([a, b], T0)?.id, 'b');
    assert.equal(mostRelevant([a, { ...b, seen: [24] }], T0)?.id, 'a'); // a's next milestone is sooner
    assert.equal(mostRelevant([{ ...a, archivedAt: T0 }], T0), null);
  });
});
