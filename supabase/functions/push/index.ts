// Supabase Edge Function: sends queued push notifications through Expo's push service.
//
// Triggered by the database (pg_net, after rows are added to public.push_queue) and, optionally,
// by a pg_cron job every minute as a safety net. Requires the header `x-push-secret`.
//
// Secrets (supabase secrets set ...):  PUSH_SECRET, optional EXPO_ACCESS_TOKEN (if you enabled
// "enhanced push security" in Expo). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided
// automatically. The service-role key stays on the server — never put it in the app.
//
// Pushes never include chat content: the database only queues "New message" for chats.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Claimed = { id: number; title: string; body: string; data: Record<string, unknown>; tokens: string[] };
type Ticket = { status: 'ok' | 'error'; id?: string; message?: string; details?: { error?: string } };

const EXPO = 'https://exp.host/--/api/v2/push/send';

Deno.serve(async (req) => {
  const secret = Deno.env.get('PUSH_SECRET');
  if (!secret || req.headers.get('x-push-secret') !== secret) return new Response('forbidden', { status: 403 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const expoToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  if (expoToken) headers.Authorization = `Bearer ${expoToken}`;

  let sent = 0, failed = 0;
  for (let round = 0; round < 10; round++) {
    const { data, error } = await db.rpc('push_claim', { p_limit: 200 });
    if (error) return new Response(`claim failed: ${error.message}`, { status: 500 });
    const batch = (data ?? []) as Claimed[];
    if (!batch.length) break;

    // One Expo message per device token.
    const messages = batch.flatMap((q) => q.tokens.map((to) => ({ q: q.id, to, msg: { to, title: q.title, body: q.body, data: q.data, sound: 'default', priority: 'high', channelId: 'community' } })));
    const done = new Set<number>();
    const retry = new Set<number>();
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100);
      try {
        const res = await fetch(EXPO, { method: 'POST', headers, body: JSON.stringify(chunk.map((c) => c.msg)) });
        if (!res.ok) { chunk.forEach((c) => retry.add(c.q)); continue; }
        const tickets = ((await res.json()) as { data: Ticket[] }).data ?? [];
        tickets.forEach((t, k) => {
          const c = chunk[k];
          if (t.status === 'ok') { done.add(c.q); sent++; return; }
          failed++;
          // The app was uninstalled or the token is invalid: forget it.
          if (t.details?.error === 'DeviceNotRegistered') { db.rpc('push_drop_token', { p_token: c.to }); done.add(c.q); }
          else retry.add(c.q);
        });
      } catch {
        chunk.forEach((c) => retry.add(c.q));
      }
    }
    // Rows with no tokens left are done too. Rows that failed stay queued (retried, max 5 attempts).
    for (const q of batch) if (!q.tokens.length) done.add(q.id);
    const finished = [...done].filter((id) => !retry.has(id));
    if (finished.length) await db.rpc('push_done', { p_ids: finished });
    if (batch.length < 200) break;
  }
  return Response.json({ sent, failed });
});
