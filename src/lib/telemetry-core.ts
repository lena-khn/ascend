// Pure rules for analytics, error reports and the rating prompt (unit-tested in tests/telemetry.test.ts).
// Nothing here touches the network or storage.

/** Screens that reveal sensitive things (recovery, private journal, faith). Counted, never named. */
const PRIVATE_SCREENS = /^\/(break|promise|letters|proof|transformation|spiritual|plan-details\/faith)(\/|$)/;

/**
 * A screen address as analytics may see it: no ids, no query, no private screen names.
 * '/habit/k3j9…' → '/habit/[id]', '/break/quit/q1' → 'private', '/journey?s=goals' → '/journey'.
 */
export function screenName(path: string): string {
  const clean = (path.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/';
  if (PRIVATE_SCREENS.test(clean)) return 'private';
  const parts = clean.split('/').map((seg, i) => {
    if (i === 0 || !seg) return seg;
    // Ids: uuids, long mixed letter/number strings, plain numbers, the app's own short ids.
    if (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(seg) || /^\d+$/.test(seg) || (/\d/.test(seg) && /^[a-z0-9_-]{6,}$/i.test(seg))) return '[id]';
    return seg;
  });
  return parts.join('/').slice(0, 80) || '/';
}

export const isEventName = (name: string) => /^[a-z][a-z0-9_]{1,47}$/.test(name);

export type Props = Record<string, string | number | boolean>;

/**
 * Only small, non-personal values may be sent: numbers, true/false, and short codes (no spaces, no
 * free text). Anything else is dropped, so a mistake in calling code can't leak something typed.
 */
export function cleanProps(props: Record<string, unknown> = {}): Props {
  const out: Props = {};
  for (const [k, v] of Object.entries(props).slice(0, 8)) {
    if (!/^[a-z][a-z0-9_]{0,23}$/.test(k)) continue;
    if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === 'string' && /^[A-Za-z0-9_.:/[\]-]{0,40}$/.test(v)) out[k] = v;
  }
  return out;
}

/** An error message without anything that could identify a person (emails, long numbers, tokens). */
export function scrubError(message: string): string {
  return message
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<token>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<id>')
    .replace(/\d{6,}/g, '<n>')
    .slice(0, 1000);
}

// ---- Rating prompt ------------------------------------------------------------------------------

export type ReviewState = { firstSeen: number; lastAsked: number | null; times: number };
export const REVIEW_RULES = { minDaysInstalled: 3, minCheckIns: 10, gapDays: 120, maxTimes: 3 } as const;
const DAY = 86_400_000;

/**
 * Ask for a store rating only at a good moment for someone who has really used the app: installed
 * 3+ days, 10+ check-ins, never twice within 120 days, never more than 3 times. (Google and Apple
 * also limit how often the system dialog shows; this keeps ASCEND well inside that.)
 */
export function shouldAskForReview(st: ReviewState, checkIns: number, now: number): boolean {
  if (now - st.firstSeen < REVIEW_RULES.minDaysInstalled * DAY) return false;
  if (checkIns < REVIEW_RULES.minCheckIns) return false;
  if (st.times >= REVIEW_RULES.maxTimes) return false;
  if (st.lastAsked && now - st.lastAsked < REVIEW_RULES.gapDays * DAY) return false;
  return true;
}

/** Which celebrations are a happy enough moment to ask (a big win, not a small tick). */
export function isHappyMoment(c: { type: string; days?: number; unit?: string }): boolean {
  if (c.type === 'level' || c.type === 'rank' || c.type === 'boss') return true;
  if (c.type === 'streak') return c.unit === 'week' ? (c.days ?? 0) >= 4 : (c.days ?? 0) >= 7;
  return false;
}
