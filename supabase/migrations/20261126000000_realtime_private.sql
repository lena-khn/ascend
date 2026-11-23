-- All Realtime channels are private (public channel access is turned off in the dashboard).
-- Topics the app uses:
--   dm:<conversation id>         typing and live receipts — conversation members only
--   room:<room id>               online members of a server/guild/challenge room — people who can use it
--   rows:<user id>:<anything>    that user's own Postgres-changes subscriptions (rows are still RLS-filtered)
create or replace function public.realtime_topic_allowed(t text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare k text := split_part(t, ':', 1); rest text := substr(t, length(split_part(t, ':', 1)) + 2);
begin
  if auth.uid() is null or rest = '' then return false; end if;
  if k = 'dm' then return in_conversation(rest::uuid); end if;
  if k = 'room' then return can_use_room(rest); end if;
  if k = 'rows' then return split_part(rest, ':', 1) = auth.uid()::text; end if;
  return false;
exception when others then return false;
end $$;
