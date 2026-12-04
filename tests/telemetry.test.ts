import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { cleanProps, isEventName, isHappyMoment, screenName, scrubError, shouldAskForReview } from '../src/lib/telemetry-core.ts';

const DAY = 86_400_000;

describe('screen names', () => {
  test('ids and queries are removed', () => {
    assert.equal(screenName('/habit/k3j9x2mwxh7mc7'), '/habit/[id]');
    assert.equal(screenName('/player/8ecb7357-e6a2-4dc8-9788-df523319cd39'), '/player/[id]');
    assert.equal(screenName('/journey?s=goals'), '/journey');
    assert.equal(screenName('/habit/new'), '/habit/new');
    assert.equal(screenName('/'), '/');
  });
  test('sensitive screens are never named', () => {
    for (const p of ['/break', '/break/urge', '/break/quit/q1', '/promise', '/letters/new', '/spiritual', '/plan-details/faith', '/transformation/measure']) assert.equal(screenName(p), 'private', p);
    assert.equal(screenName('/plan-details/training'), '/plan-details/training');
  });
});

describe('what may be sent', () => {
  test('only short codes, numbers and booleans', () => {
    assert.deepEqual(cleanProps({ from: 'home', late: true, n: 3.14159, title: 'Read 20 pages', Bad: 1, note: 'x'.repeat(50) }), { from: 'home', late: true, n: 3.14 });
  });
  test('event names', () => {
    assert.equal(isEventName('habit_complete'), true);
    assert.equal(isEventName('Habit Complete'), false);
  });
  test('error messages lose emails, tokens and ids', () => {
    const m = scrubError('Failed for sam@example.com id 8ecb7357-e6a2-4dc8-9788-df523319cd39 token eyJhbGc.eyJzdWIi.abc phone 03001234567');
    assert.equal(m.includes('sam@example.com'), false);
    assert.equal(m.includes('8ecb7357'), false);
    assert.equal(m.includes('eyJ'), false);
    assert.equal(m.includes('03001234567'), false);
  });
});

describe('rating prompt', () => {
  const now = Date.now();
  test('only for people who really use the app', () => {
    assert.equal(shouldAskForReview({ firstSeen: now - DAY, lastAsked: null, times: 0 }, 50, now), false, 'too new');
    assert.equal(shouldAskForReview({ firstSeen: now - 10 * DAY, lastAsked: null, times: 0 }, 4, now), false, 'too few check-ins');
    assert.equal(shouldAskForReview({ firstSeen: now - 10 * DAY, lastAsked: null, times: 0 }, 12, now), true);
  });
  test('never pushy', () => {
    assert.equal(shouldAskForReview({ firstSeen: now - 300 * DAY, lastAsked: now - 30 * DAY, times: 1 }, 99, now), false, '120-day gap');
    assert.equal(shouldAskForReview({ firstSeen: now - 900 * DAY, lastAsked: now - 200 * DAY, times: 3 }, 99, now), false, 'max 3 times');
    assert.equal(shouldAskForReview({ firstSeen: now - 300 * DAY, lastAsked: now - 130 * DAY, times: 1 }, 99, now), true);
  });
  test('happy moments only', () => {
    assert.equal(isHappyMoment({ type: 'level' }), true);
    assert.equal(isHappyMoment({ type: 'streak', days: 7, unit: 'day' }), true);
    assert.equal(isHappyMoment({ type: 'streak', days: 3, unit: 'day' }), false);
    assert.equal(isHappyMoment({ type: 'xp' }), false);
    assert.equal(isHappyMoment({ type: 'undo' }), false);
  });
});
