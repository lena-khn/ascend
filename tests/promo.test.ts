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

describe('four_daily', () => {
  const c = cfg({ mode: 'four_daily' });
  test('at most once per app session', () => {
    assert.equal(reason(decide(c, EMPTY_PROMO_STATE, ctx({ shownThisSession: true }))), 'session');
  });
  test('needs the minimum gap (3 h by default) since the last one', () => {
    const s = recordShown(EMPTY_PROMO_STATE, at(5, 30));
    assert.equal(reason(decide(c, s, ctx({ now: at(8) }))), 'gap');
    assert.equal(reason(decide(c, s, ctx({ now: at(8, 31) }))), 'show');
  });
  test('one per quarter of the day, so they are spread out', () => {
    const s = recordShown(EMPTY_PROMO_STATE, at(12, 5));
    assert.equal(reason(decide(cfg({ mode: 'four_daily', minGapMinutes: 0 }), s, ctx({ now: at(17, 50) }))), 'slot');
    assert.equal(reason(decide(cfg({ mode: 'four_daily', minGapMinutes: 0 }), s, ctx({ now: at(18, 1) }))), 'show');
  });
  test('four a day, then nothing until local midnight', () => {
    let s = EMPTY_PROMO_STATE;
    const times = [at(1), at(7), at(13), at(19)];
    for (const t of times) {
      assert.equal(reason(decide(c, s, ctx({ now: t }))), 'show');
      s = recordShown(s, t);
    }
    assert.equal(s.countToday, 4);
    assert.equal(reason(decide(c, s, ctx({ now: at(23, 30) }))), 'daily_cap');
    // Past midnight the count resets, but the 3 h gap from 19:00 still applies.
    assert.equal(reason(decide(c, s, ctx({ now: at(0, 30, 26) }))), 'show');
    assert.equal(rollDay(s, at(0, 30, 26)).countToday, 0);
  });
});

describe('every_open', () => {
  const c = cfg({ mode: 'every_open' });
  test('shows on every opening, even many a day', () => {
    let s = EMPTY_PROMO_STATE;
    for (let i = 0; i < 8; i++) {
      const t = at(8) + i * 40 * MIN;
      assert.equal(reason(decide(c, s, ctx({ now: t }))), 'show', `opening ${i}`);
      s = recordShown(s, t);
    }
  });
  test('but only once per session', () => {
    assert.equal(reason(decide(c, EMPTY_PROMO_STATE, ctx({ shownThisSession: true }))), 'session');
  });
  test('never right after a dismissal', () => {
    const s = recordDismissed(recordShown(EMPTY_PROMO_STATE, at(9)), at(9, 1));
    assert.equal(reason(decide(c, s, ctx({ now: at(9, 30) }))), 'cooldown');
    assert.equal(reason(decide(c, s, ctx({ now: at(10, 2) }))), 'show');
  });
  test('a new session starts after enough time in the background', () => {
    assert.equal(isNewSession(null, at(9), c), false);
    assert.equal(isNewSession(at(9), at(9, 10), c), false);
    assert.equal(isNewSession(at(9), at(9, 30), c), true);
  });
});

describe('custom', () => {
  test('uses the configured daily cap and gap', () => {
    const c = cfg({ mode: 'custom', maxPerDay: 2, minGapMinutes: 60 });
    let s = recordShown(EMPTY_PROMO_STATE, at(8));
    assert.equal(reason(decide(c, s, ctx({ now: at(8, 30) }))), 'gap');
    assert.equal(reason(decide(c, s, ctx({ now: at(9) }))), 'show');
    s = recordShown(s, at(9));
    assert.equal(reason(decide(c, s, ctx({ now: at(20) }))), 'daily_cap');
  });
  test('no time-of-day windows in custom mode', () => {
    const c = cfg({ mode: 'custom', maxPerDay: 10, minGapMinutes: 0 });
    const s = recordShown(EMPTY_PROMO_STATE, at(8));
    assert.equal(reason(decide(c, s, ctx({ now: at(8, 1) }))), 'show');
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
    assert.equal(c.mode, 'four_daily');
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
