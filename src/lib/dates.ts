/** Local calendar date key, YYYY-MM-DD. */
export function dateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// Date keys are immutable strings, so day arithmetic is memoised: streak and calendar code calls
// these thousands of times per render with the same inputs. Bounded so it can't grow forever.
const CACHE_MAX = 20_000;
const added = new Map<string, string>();
const weekdays = new Map<string, number>();

export function addDays(key: string, n: number): string {
  const k = `${key}|${n}`;
  const hit = added.get(k);
  if (hit !== undefined) return hit;
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  const out = dateKey(d);
  if (added.size >= CACHE_MAX) added.clear();
  added.set(k, out);
  return out;
}

/** Last `n` date keys ending today (oldest first). */
export function lastDays(n: number, end: string = dateKey()): string[] {
  return Array.from({ length: n }, (_, i) => addDays(end, i - (n - 1)));
}

export function weekday(key: string): number {
  let wd = weekdays.get(key);
  if (wd === undefined) {
    wd = fromKey(key).getDay();
    if (weekdays.size >= CACHE_MAX) weekdays.clear();
    weekdays.set(key, wd);
  }
  return wd;
}

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dayShort(key: string): string {
  return DAY[weekday(key)];
}

export function prettyDate(key: string): string {
  const d = fromKey(key);
  return `${DAY[d.getDay()]}, ${MONTH[d.getMonth()]} ${d.getDate()}`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000);
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}
