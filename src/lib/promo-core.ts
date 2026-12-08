// Premium promotion popup: the pure scheduling rules (no React, no storage, no network), so they
// can be unit-tested (tests/promo.test.ts). The app side lives in src/lib/promo.ts and
// src/components/premium-promo.tsx.
//
// Modes (set server-side in public.remote_config, key 'premium_popup'):
//   four_daily  at most 4 a day, spread out: the local day is cut into 4 equal windows (00–06,
//               06–12, 12–18, 18–24) with at most one popup per window, and at least `minGapMinutes`
//               (default 3 h) between two popups.
//   every_open  once per app opening (a cold start, or coming back after `sessionGapMinutes` in the
//               background), shown a few seconds after the main screen has loaded.
//   custom      `maxPerDay` a day with at least `minGapMinutes` between them.
// Always: never for Premium users, before sign-in, during onboarding or away from a main tab
// screen; at most once per app session; never within `dismissCooldownMinutes` of a dismissal.
// The daily count resets at local midnight.
//
// Guardrails (GUARDRAILS below) sit on top of every mode and can't be loosened from the server:
// at most one popup per local day, nothing for 3 days after "Not now" or close, and nothing in the
// first 2 days after joining. The server config can make it rarer, never more frequent.

export type PromoMode = 'four_daily' | 'every_open' | 'custom';

export type PromoConfig = {
  enabled: boolean;
  mode: PromoMode;
  /** custom mode: popups per local day (1–24). */
  maxPerDay: number;
  /** custom and four_daily: minimum minutes between two popups. */
  minGapMinutes: number;
  /** No popup for this long after the person closed one (every mode). */
  dismissCooldownMinutes: number;
  /** Wait this long on a main screen before showing, so the screen has loaded and settled. */
  delaySeconds: number;
  /** Time in the background after which coming back counts as a new app opening. */
  sessionGapMinutes: number;
};

export const DEFAULT_PROMO_CONFIG: PromoConfig = {
  enabled: true,
  mode: 'custom',
  maxPerDay: 1,
  minGapMinutes: 20 * 60,
  dismissCooldownMinutes: 3 * 24 * 60,
  delaySeconds: 4,
  sessionGapMinutes: 30,
};

/** What this device remembers between launches. */
export type PromoState = {
  /** Local date (YYYY-MM-DD) that `countToday` belongs to. */
  day: string;
  countToday: number;
  lastShownAt: number | null;
  lastDismissedAt: number | null;
};

export const EMPTY_PROMO_STATE: PromoState = { day: '', countToday: 0, lastShownAt: null, lastDismissedAt: null };

/** What is true right now in the app. */
export type PromoContext = {
  now: number;
  premium: boolean;
  signedIn: boolean;
  onboarded: boolean;
  /** On a main tab screen, with no mission, workout, timer, chat, payment or form open. */
  onMainScreen: boolean;
  /** Something else is on top (a celebration, the keyboard, another popup). */
  busy: boolean;
  /** A popup was already shown in this app session. */
  shownThisSession: boolean;
  /** Purchases can be made (or tested) on this build. */
  canSell: boolean;
  /** When this person finished onboarding (ms). New players get time to settle in first. */
  joinedAt?: number;
};

/** Hard limits that apply in every mode, whatever the server says. */
export const GUARDRAILS = { maxPerDay: 1, dismissQuietDays: 3, newPlayerDays: 2 } as const;

export type PromoDecision = { show: true } | { show: false; reason: string };

const MIN = 60_000;
const clamp = (n: unknown, lo: number, hi: number, fallback: number) => {
  const v = typeof n === 'number' ? n : typeof n === 'string' && n.trim() !== '' ? Number(n) : NaN;
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback;
};

/**
 * Read the server row (snake_case JSON) into a safe config. Anything missing or invalid falls back
 * to the defaults, so a typo in the database can never spam people or crash the app.
 */
export function parsePromoConfig(raw: unknown): PromoConfig {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_PROMO_CONFIG;
  const mode: PromoMode = r.mode === 'every_open' || r.mode === 'custom' || r.mode === 'four_daily' ? r.mode : d.mode;
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : d.enabled,
    mode,
    maxPerDay: clamp(r.max_per_day, 1, 24, d.maxPerDay),
    minGapMinutes: clamp(r.min_gap_minutes, 0, 24 * 60, d.minGapMinutes),
    dismissCooldownMinutes: clamp(r.dismiss_cooldown_minutes, 1, 7 * 24 * 60, d.dismissCooldownMinutes),
    delaySeconds: clamp(r.delay_seconds, 1, 120, d.delaySeconds),
    sessionGapMinutes: clamp(r.session_gap_minutes, 1, 24 * 60, d.sessionGapMinutes),
  };
}

/** Local calendar date of a timestamp. */
export function localDay(at: number) {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Which of `slots` equal windows of the local day `at` falls in. */
export function daySlot(at: number, slots: number) {
  const d = new Date(at);
  const minutes = d.getHours() * 60 + d.getMinutes();
  return Math.min(slots - 1, Math.floor((minutes * slots) / (24 * 60)));
}

/** The state with the daily count reset if the local day changed. */
export function rollDay(state: PromoState, now: number): PromoState {
  const day = localDay(now);
  return state.day === day ? state : { ...state, day, countToday: 0 };
}

/** Daily cap and minimum gap for a mode (null = no cap / no gap). */
export function limits(cfg: PromoConfig): { maxPerDay: number | null; minGapMinutes: number; slots: number | null } {
  if (cfg.mode === 'four_daily') return { maxPerDay: 4, minGapMinutes: cfg.minGapMinutes, slots: 4 };
  if (cfg.mode === 'custom') return { maxPerDay: cfg.maxPerDay, minGapMinutes: cfg.minGapMinutes, slots: null };
  return { maxPerDay: null, minGapMinutes: 0, slots: null };
}

/** Should the popup appear now? */
export function decide(cfg: PromoConfig, stored: PromoState, ctx: PromoContext): PromoDecision {
  const no = (reason: string): PromoDecision => ({ show: false, reason });
  if (!cfg.enabled) return no('disabled');
  if (ctx.premium) return no('premium');
  if (!ctx.canSell) return no('cannot_sell');
  if (!ctx.signedIn) return no('signed_out');
  if (!ctx.onboarded) return no('onboarding');
  if (!ctx.onMainScreen) return no('not_main_screen');
  if (ctx.busy) return no('busy');
  if (ctx.shownThisSession) return no('session');
  const s = rollDay(stored, ctx.now);
  const DAY = 24 * 60 * MIN;
  if (ctx.joinedAt !== undefined && ctx.now - ctx.joinedAt < GUARDRAILS.newPlayerDays * DAY) return no('new_player');
  if (s.countToday >= GUARDRAILS.maxPerDay) return no('daily_cap');
  if (s.lastDismissedAt !== null && ctx.now >= s.lastDismissedAt && ctx.now - s.lastDismissedAt < GUARDRAILS.dismissQuietDays * DAY) return no('cooldown');
  if (s.lastDismissedAt !== null && ctx.now - s.lastDismissedAt < cfg.dismissCooldownMinutes * MIN && ctx.now >= s.lastDismissedAt) return no('cooldown');
  const lim = limits(cfg);
  if (lim.maxPerDay !== null && s.countToday >= lim.maxPerDay) return no('daily_cap');
  if (s.lastShownAt !== null && ctx.now >= s.lastShownAt) {
    if (lim.minGapMinutes > 0 && ctx.now - s.lastShownAt < lim.minGapMinutes * MIN) return no('gap');
    if (lim.slots !== null && localDay(s.lastShownAt) === s.day && daySlot(s.lastShownAt, lim.slots) === daySlot(ctx.now, lim.slots)) return no('slot');
  }
  return { show: true };
}

/** Record that the popup was shown. */
export function recordShown(state: PromoState, now: number): PromoState {
  const s = rollDay(state, now);
  return { ...s, countToday: s.countToday + 1, lastShownAt: now };
}

/** Record that the person closed it without buying. */
export function recordDismissed(state: PromoState, now: number): PromoState {
  return { ...rollDay(state, now), lastDismissedAt: now };
}

/** Does coming back to the app after `backgroundedAt` start a new app session? */
export function isNewSession(backgroundedAt: number | null, now: number, cfg: PromoConfig) {
  return backgroundedAt !== null && now - backgroundedAt >= cfg.sessionGapMinutes * MIN;
}

/** Restore a stored state safely (bad JSON / old shapes become an empty state). */
export function parsePromoState(raw: string | null): PromoState {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<PromoState>) : null;
    if (!v || typeof v !== 'object') return EMPTY_PROMO_STATE;
    const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
    return { day: typeof v.day === 'string' ? v.day : '', countToday: num(v.countToday) ?? 0, lastShownAt: num(v.lastShownAt), lastDismissedAt: num(v.lastDismissedAt) };
  } catch {
    return EMPTY_PROMO_STATE;
  }
}

/** Main tab screens where a popup may appear. Everything else (missions, workouts, timers, chats, forms, payment) is off limits. */
export const PROMO_SCREENS = new Set(['/', '/journey', '/progress', '/community', '/profile']);
