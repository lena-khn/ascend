-- Read-only security audit of the live database. Every row returned is a problem to look at;
-- an empty result means all checks passed.
with
no_rls as (
  select 'table without row level security' as issue, c.relname::text as name
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
),
anon_writes as (
  select distinct 'anon can write to table' as issue, table_name::text
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon' and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')
),
definer_no_path as (
  select 'security definer function without fixed search_path' as issue, p.proname::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
),
internal_exposed as (
  select 'internal function callable by app users' as issue, p.proname::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('notify', 'push_enqueue', 'push_claim', 'push_done', 'push_drop_token', 'push_text', 'challenge_award', 'challenge_after',
                      'challenge_announce', 'challenge_person', 'challenge_did', 'challenge_met', 'challenge_done_days', 'challenge_group_period',
                      'in_quiet_hours', 'guard_repeat')
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
),
open_buckets as (
  select 'public storage bucket' as issue, id::text from storage.buckets where public
),
anon_policies as (
  select 'policy that lets anyone (anon) read' as issue, tablename || ': ' || policyname
  from pg_policies where schemaname = 'public' and ('anon' = any(roles) or 'public' = any(roles)) and cmd in ('SELECT', 'ALL') and qual = 'true'
)
select * from no_rls union all select * from anon_writes union all select * from definer_no_path
union all select * from internal_exposed union all select * from open_buckets union all select * from anon_policies
order by 1, 2;
