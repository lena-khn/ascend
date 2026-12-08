// Unit tests for the Premium popup scheduling rules (src/lib/promo-core.ts). Run: npm test
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  DEFAULT_PROMO_CONFIG, EMPTY_PROMO_STATE, daySlot, decide, isNewSession, localDay, parsePromoConfig, parsePromoState, PROMO_SCREENS, recordDismissed, recordShown, rollDay,
  type PromoConfig, type PromoContext, type PromoState,
} from '../src/lib/promo-core.ts';

const MIN = 60_000;
/** A local time on 25 Nov 2026 (the device's own time zone, like the app). */
const at = (h: number, m = 0, day = 25) => new Date(2026, 10, day, h, m).getTime();
const cfg = (over: Partial<PromoConfig> = {}): PromoConfig => ({ ...DEFAULT_PROMO_CONFIG, ...over });
const ctx = (over: Partial<PromoContext> = {}): PromoContext => ({
  now: at(9), premium: false, signedIn: true, onboarded: true, onMainScreen: true, busy: false, shownThisSession: false, canSell: true, ...over,
});
const reason = (d: ReturnType<typeof decide>) => (d.show ? 'show' : d.reason);

describe('who never sees it', () => {
  test('a free, signed-in, onboarded person on a main screen does', () => {
    assert.equal(reason(decide(cfg(), EMPTY_PROMO_STATE, ctx())), 'show');
  });
  test('Premium users never', () => {
    for (const mode of ['four_daily', 'every_open', 'custom'] as const) assert.equal(reason(decide(cfg({ mode }), EMPTY_PROMO_STATE, ctx({ premium: true }))), 'premium');
  });
  test('switched off on the server', () => {
    assert.equal(reason(decide(cfg({ enabled: false }), EMPTY_PROMO_STATE, ctx())), 'disabled');
  });
  test('before sign-in, during onboarding, away from main screens, while busy', () => {
    assert.equal(reason(decide(cfg(), EMPTY_PROMO_STATE, ctx({ signedIn: false }))), 'signed_out');
    assert.equal(reason(decide(cfg(), EMPTY_PROMO_STATE, ctx({ onboarded: false }))), 'onboarding');
    assert.equal(reason(decide(cfg(), EMPTY_PROMO_STATE, ctx({ onMainScreen: false }))), 'not_main_screen');
    assert.equal(reason(decide(cfg(), EMPTY_PROMO_STATE, ctx({ busy: true }))), 'busy');
  });
  test('builds that cannot sell Premium (e.g. iPhone without IAP)', () => {
    assert.equal(reason(decide(cfg(), EMPTY_PROMO_STATE, ctx({ canSell: false }))), 'cannot_sell');
  });
  test('only main tab screens qualify', () => {
    assert.ok(PROMO_SCREENS.has('/'));
    for (const p of ['/mission/1', '/workout', '/timer', '/dm/abc', '/premium', '/habit/new', '/welcome']) assert.ok(!PROMO_SCREENS.has(p), p);
  });
});

describe('guardrails (every mode, whatever the server says)', () => {
  const modes = ['four_daily', 'every_open', 'custom'] as const;
  test('at most once per app session', () => {
    for (const mode of modes) assert.equal(reason(decide(cfg({ mode }), EMPTY_PROMO_STATE, ctx({ shownThisSession: true }))), 'session');
  });
  test('at most one popup per local day, even in four_daily and every_open', () => {
    for (const mode of modes) {
      const c = cfg({ mode, maxPerDay: 24, minGapMinutes: 0, dismissCooldownMinutes: 1 });
      const s = recordShown(EMPTY_PROMO_STATE, at(7));
      assert.equal(reason(decide(c, s, ctx({ now: at(19) }))), 'daily_cap', mode);
      // The next local day it may show again.
      assert.equal(reason(decide(c, s, ctx({ now: at(9, 0, 26) }))), 'show', mode);
    }
  });
  test('three quiet days after the person closes it', () => {
    for (const mode of modes) {
      const c = cfg({ mode, dismissCooldownMinutes: 1, minGapMinutes: 0 });
      const s = recordDismissed(recordShown(EMPTY_PROMO_STATE, at(9)), at(9, 1));
      assert.equal(reason(decide(c, s, ctx({ now: at(9, 0, 27) }))), 'cooldown', mode);
      assert.equal(reason(decide(c, s, ctx({ now: at(9, 2, 28) }))), 'show', mode);
    }
  });
  test('nothing in the first two days after joining', () => {
    assert.equal(reason(decide(cfg(), EMPTY_PROMO_STATE, ctx({ joinedAt: at(8), now: at(9, 0, 26) }))), 'new_player');
    assert.equal(reason(decide(cfg(), EMPTY_PROMO_STATE, ctx({ joinedAt: at(8), now: at(9, 0, 27) }))), 'show');
  });
});

describe('modes can only make it rarer', () => {
  test('four_daily: the minimum gap still applies across midnight', () => {
    const c = cfg({ mode: 'four_daily', minGapMinutes: 180 });
    const s = recordShown(EMPTY_PROMO_STATE, at(23));
    assert.equal(reason(decide(c, s, ctx({ now: at(0, 30, 26) }))), 'gap');
    assert.equal(reason(decide(c, s, ctx({ now: at(2, 1, 26) }))), 'show');
    assert.equal(rollDay(s, at(0, 30, 26)).countToday, 0);
  });
  test('custom: a longer server gap is respected', () => {
    const c = cfg({ mode: 'custom', maxPerDay: 1, minGapMinutes: 48 * 60 });
    const s = recordShown(EMPTY_PROMO_STATE, at(8));
    assert.equal(reason(decide(c, s, ctx({ now: at(9, 0, 26) }))), 'gap');
    assert.equal(reason(decide(c, s, ctx({ now: at(9, 0, 27) }))), 'show');
  });
  test('the default is one a day with a 20 h gap', () => {
    assert.equal(DEFAULT_PROMO_CONFIG.mode, 'custom');
    assert.equal(DEFAULT_PROMO_CONFIG.maxPerDay, 1);
    assert.equal(DEFAULT_PROMO_CONFIG.minGapMinutes, 20 * 60);
  });
  test('a new session starts after enough time in the background', () => {
    const c = cfg({ mode: 'every_open' });
    assert.equal(isNewSession(null, at(9), c), false);
    assert.equal(isNewSession(at(9), at(9, 10), c), false);
    assert.equal(isNewSession(at(9), at(9, 30), c), true);
  });
  test('daySlot splits the day into equal windows', () => {
    assert.equal(daySlot(at(5, 59), 4), 0);
    assert.equal(daySlot(at(18, 1), 4), 3);
    assert.equal(localDay(at(9)), '2026-11-25');
  });
});

describe('config and storage', () => {
  test('server JSON is parsed with safe fallbacks', () => {
    assert.deepEqual(parsePromoConfig(null), DEFAULT_PROMO_CONFIG);
    const c = parsePromoConfig({ enabled: false, mode: 'custom', max_per_day: 2, min_gap_minutes: '90', dismiss_cooldown_minutes: 15 });
    assert.equal(c.enabled, false);
    assert.equal(c.mode, 'custom');
    assert.equal(c.maxPerDay, 2);
    assert.equal(c.minGapMinutes, 90);
    assert.equal(c.dismissCooldownMinutes, 15);
  });
  test('bad values are clamped or ignored', () => {
    const c = parsePromoConfig({ enabled: 'yes', mode: 'always', max_per_day: 500, min_gap_minutes: -5, delay_seconds: 'abc' });
    assert.equal(c.enabled, true);
    assert.equal(c.mode, DEFAULT_PROMO_CONFIG.mode);
    assert.equal(c.maxPerDay, 24);
    assert.equal(c.minGapMinutes, 0);
    assert.equal(c.delaySeconds, DEFAULT_PROMO_CONFIG.delaySeconds);
  });
  test('stored state survives bad JSON', () => {
    assert.deepEqual(parsePromoState(null), EMPTY_PROMO_STATE);
    assert.deepEqual(parsePromoState('{oops'), EMPTY_PROMO_STATE);
    const s: PromoState = { day: '2026-11-25', countToday: 2, lastShownAt: at(9), lastDismissedAt: null };
    assert.deepEqual(parsePromoState(JSON.stringify(s)), s);
  });
  test('local day and day windows', () => {
    assert.equal(localDay(at(23, 59)), '2026-11-25');
    assert.equal(localDay(at(0, 0, 26)), '2026-11-26');
    assert.deepEqual([at(0), at(5, 59), at(6), at(12), at(18), at(23, 59)].map((t) => daySlot(t, 4)), [0, 0, 1, 2, 3, 3]);
  });
  test('dismissal does not count as a show', () => {
    const s = recordDismissed(EMPTY_PROMO_STATE, at(9));
    assert.equal(s.countToday, 0);
    assert.equal(s.lastDismissedAt, at(9));
  });
});
