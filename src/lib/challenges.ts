// Community challenges (member-created and official). All scoring, streaks, rewards and
// announcements are calculated on the server from real records — see
// supabase/migrations/20261128000000_challenges.sql. This file only calls those functions.
import { dateKey } from '@/lib/dates';
import { supabase, userChannel } from '@/lib/supabase';
import { track } from '@/lib/telemetry';
import type { Crest } from '@/lib/social';

export type Track = 'checkin' | 'habit' | 'workout' | 'timed' | 'proof' | 'reflection' | 'xp';
export type StreakRule = 'all' | 'percent' | 'total';
export type DirectoryFilter = 'all' | 'trending' | 'popular' | 'beginner' | 'team' | 'friends' | 'mine';

export type ChallengeCard = { id: string; title: string; description: string; category: string; starts: string; ends: string; days: number; kind: 'solo' | 'guild' | 'team';
  visibility: 'public' | 'private' | 'invite'; track: Track; requires_proof: boolean; participants: number; active_today: number; active_3d: number; xp_reward: number;
  reward: string; creator_id: string | null; creator_name: string | null; official: boolean; joined: boolean; friends_in: number; status: 'active' | 'cancelled' };

export type ChallengeInfo = { id: string; title: string; description: string; rules: string[]; category: string; starts: string; ends: string; kind: 'solo' | 'guild' | 'team';
  visibility: 'public' | 'private' | 'invite'; track: Track; frequency: 'daily' | 'weekly'; per_week: number; rest_days: number[]; min_minutes: number; requires_proof: boolean;
  proof_rule: string; max_participants: number | null; streak_rule: StreakRule; streak_percent: number; streak_target: number; xp_reward: number; milestones: number[];
  reward: string; status: 'active' | 'cancelled'; creator_id: string | null; creator_name: string | null; official: boolean; participants: number; required: number;
  joined: boolean; left_before: boolean; invited: boolean; my_team: string | null; can_manage: boolean; today: string };

export type Me = { done: number; pending: number; streak: number; best: number; today_done: boolean; today_status: 'valid' | 'pending' | 'approved' | 'rejected' | null; verified: number; awards: string[] };
export type Group = { current: number; best: number; success_days: number; period_no: number; periods_total: number; members: number; done_now: number; needed_now: number; rule: string; next_milestone: number | null };
export type BoardRow = { user_id: string; name: string; username: string | null; crest: Crest; team_id: string | null; team_name: string | null; done: number; pending: number;
  streak: number; best: number; pct: number; today_done: boolean; completed: boolean; verified: number; next_milestone: number | null; place: number; is_me: boolean };
export type TeamRow = { team_id: string; name: string; members: number; completions: number; consistency: number; streak: number; best: number; place: number; mine: boolean };
export type History = { id: string; title: string; category: string; starts: string; ends: string; kind: string; state: 'active' | 'upcoming' | 'completed' | 'ended' | 'left' | 'cancelled';
  done: number; required: number; streak: number; best: number; awards: number; xp: number; official: boolean; mine: boolean };
export type Dashboard = { participants: number; joined_today: number; done_today: number; pending_today: number; proofs_waiting: number; pending_people: { user_id: string; name: string }[] };
export type ReviewItem = { user_id: string; name: string; day: string; note: string; proof_path: string | null; minutes: number; created_at: string };

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const directory = (q = '', category = '', filter: DirectoryFilter = 'all') => rpc<ChallengeCard[]>('challenge_directory', { p_query: q, p_category: category, p_filter: filter });
export const info = async (id: string) => (await rpc<ChallengeInfo[]>('challenge_info', { p_event: id }))[0] ?? null;
export const me = async (id: string) => (await rpc<Me[]>('challenge_me', { p_event: id }))[0] ?? null;
export const group = async (id: string, team: string | null = null) => (await rpc<Group[]>('challenge_group', { p_event: id, p_team: team }))[0] ?? null;
export const board = (id: string, scope: 'overall' | 'daily' | 'friends' = 'overall') => rpc<BoardRow[]>('challenge_board', { p_event: id, p_scope: scope });
export const teamBoard = (id: string) => rpc<TeamRow[]>('challenge_team_board', { p_event: id });
export const history = () => rpc<History[]>('my_challenges');
/** Creating a challenge unlocks at a server-checked XP total (joining is always free). */
export type CreateStatus = { xp: number; needed: number; allowed: boolean };
export const createStatus = async () => (await rpc<CreateStatus[]>('challenge_create_status'))[0] ?? null;
export const dashboard = async (id: string) => (await rpc<Dashboard[]>('challenge_dashboard', { p_event: id }))[0] ?? null;
export const reviewQueue = (id: string) => rpc<ReviewItem[]>('challenge_review_queue', { p_event: id });
export const announcements = (id: string) => rpc<number[]>('challenge_feed', { p_event: id, p_limit: 20 });

export const create = (p: Record<string, unknown>) => rpc<string>('challenge_create', { p });
export const update = (id: string, p: Record<string, unknown>) => rpc('challenge_update', { p_event: id, p });
export const cancel = (id: string, reason = '') => rpc('challenge_cancel', { p_event: id, p_reason: reason });
export const join = (id: string, on: boolean) => rpc('event_join', { p_event: id, p_join: on }).then((r) => { track(on ? 'challenge_join' : 'challenge_leave'); return r; });
export const invite = (id: string, friend: string) => rpc('event_invite', { p_event: id, target: friend });
export const createTeam = (id: string, name: string) => rpc<string>('challenge_team_create', { p_event: id, p_name: name });
export const joinTeam = (id: string, team: string) => rpc('challenge_team_join', { p_event: id, p_team: team });
export const removePerson = (id: string, user: string) => rpc('challenge_remove', { p_event: id, p_user: user });
export const review = (id: string, user: string, day: string, approve: boolean) => rpc('challenge_review', { p_event: id, p_user: user, p_day: day, p_approve: approve });
export const report = (id: string, user: string | null, reason: string, detail: string | null = null) => rpc('report_challenge', { p_event: id, p_user: user, p_reason: reason, p_detail: detail });

/** Record today's completion (local date, so time zones are respected). Returns 'valid' or 'pending' (proof awaiting review). */
export const checkin = (id: string, extra: { minutes?: number; note?: string; proof?: string | null } = {}) =>
  rpc<'valid' | 'pending'>('challenge_checkin', { p_event: id, p_day: dateKey(), p_minutes: extra.minutes ?? 0, p_note: extra.note ?? '', p_proof: extra.proof ?? null });

/** Live updates for one challenge: new completions and people joining or leaving. */
export function live(me_: string, id: string, onChange: () => void) {
  if (!supabase) return () => {};
  const client = supabase;
  let t: ReturnType<typeof setTimeout> | null = null;
  const bump = () => { if (t) clearTimeout(t); t = setTimeout(onChange, 300); };
  const ch = userChannel(me_, `challenge:${id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'challenge_checkins', filter: `event_id=eq.${id}` }, bump)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'event_participants', filter: `event_id=eq.${id}` }, bump)
    .subscribe();
  return () => { if (t) clearTimeout(t); client.removeChannel(ch); };
}

export const CATEGORIES: { id: string; label: string }[] = [
  { id: 'discipline', label: 'Discipline' }, { id: 'fitness', label: 'Fitness' }, { id: 'calisthenics', label: 'Calisthenics' }, { id: 'learning', label: 'Learning' },
  { id: 'reading', label: 'Reading' }, { id: 'mindset', label: 'Mindset' }, { id: 'productivity', label: 'Productivity' }, { id: 'health', label: 'Health' }, { id: 'beginner', label: 'Beginner' },
];
export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id.charAt(0).toUpperCase() + id.slice(1);

export const TRACKS: { id: Exclude<Track, 'xp'>; label: string; sub: string }[] = [
  { id: 'checkin', label: 'Simple check-in', sub: 'Tap done each day' },
  { id: 'habit', label: 'Habit record', sub: 'Verified when the habit is logged in the app' },
  { id: 'workout', label: 'Workout log', sub: 'Verified when a workout is logged in the app' },
  { id: 'timed', label: 'Timed session', sub: 'Record minutes, with a minimum' },
  { id: 'reflection', label: 'Written reflection', sub: 'A few sentences each day' },
  { id: 'proof', label: 'Photo or video proof', sub: 'The creator reviews each submission' },
];
export const trackLabel = (t: Track) => (t === 'xp' ? 'Counts your missions automatically' : TRACKS.find((x) => x.id === t)?.label ?? t);

export const AWARD_LABEL: Record<string, string> = {
  day_7: 'Consistency badge', day_14: 'Discipline badge', day_21: 'Three-week badge', day_30: '30-Day Champion', day_60: 'Advanced Consistency', day_90: 'Elite Discipline', complete: 'Challenge completed',
};
export const awardLabel = (k: string) => AWARD_LABEL[k] ?? (k.startsWith('day_') ? `Day ${k.slice(4)} badge` : k);

export function ruleText(c: Pick<ChallengeInfo, 'streak_rule' | 'streak_percent' | 'streak_target'>) {
  return c.streak_rule === 'all' ? 'Everyone completes the day' : c.streak_rule === 'percent' ? `${c.streak_percent}% of members complete the day` : `The group reaches ${c.streak_target} completions a day`;
}
const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
export const restText = (d: number[]) => (d.length ? `Rest days: ${d.map((x) => WEEKDAYS[x]).join(', ')} — they never break a streak.` : 'No fixed rest days.');
