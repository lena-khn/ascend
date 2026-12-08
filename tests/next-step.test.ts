// Unit tests for the Home "Next step" rules. Run: npm test
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { nextStep } from '../src/lib/next-step.ts';

const today = '2026-12-08';
const base = { total: 0, streak: 0, comeback: null, missed: null, today, doneToday: 0, open: [{ id: 'a', title: 'Deep work' }, { id: 'b', title: 'Read' }], nextXp: 20, paused: false, firstEver: false };

describe('next step', () => {
  test('says nothing on a paused day or before the first check-in', () => {
    assert.equal(nextStep({ ...base, paused: true }), null);
    assert.equal(nextStep({ ...base, firstEver: true }), null);
  });
  test('comeback comes first, then a recoverable miss', () => {
    assert.equal(nextStep({ ...base, comeback: 2, missed: '2026-12-07' })?.key, 'comeback');
    const r = nextStep({ ...base, missed: '2026-12-07' });
    assert.equal(r?.key, 'recover');
    assert.equal(r?.href, '/recover?date=2026-12-07');
    assert.match(r!.line, /^Yesterday/);
    assert.match(nextStep({ ...base, missed: '2026-12-06' })!.line, /^Two days ago/);
  });
  test('names the level-up only when the next quest really reaches it', () => {
    // Level 2 starts at 100 XP.
    assert.equal(nextStep({ ...base, total: 85, nextXp: 20 })?.key, 'level');
    assert.notEqual(nextStep({ ...base, total: 50, nextXp: 20 })?.key, 'level');
  });
  test('streak at risk, then the last one of the day', () => {
    assert.equal(nextStep({ ...base, total: 10, streak: 4 })?.line, 'One quest keeps your 4-day streak going.');
    assert.equal(nextStep({ ...base, total: 10, streak: 4, doneToday: 3, open: [{ id: 'b', title: 'Read' }] })?.key, 'last');
    assert.equal(nextStep({ ...base, total: 10, streak: 4, doneToday: 1 }), null);
    assert.equal(nextStep({ ...base, total: 10, open: [] }), null);
  });
});
