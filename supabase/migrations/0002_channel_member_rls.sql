-- Mumble 2.0 — fix channel-membership RLS (0002_channel_member_rls.sql)
--
-- Why this exists: the 0001 policies checked membership with
--   exists (select 1 from public.channel_members m where ...)
-- inside the channel_members SELECT policy itself. Postgres applies
-- the same policy to that inner query, so the check can never see a
-- row: membership selects returned nothing even though the member
-- row existed. Live symptom: creating a channel succeeded (the
-- creator is inserted as owner), but the channel list still showed
-- "Join" instead of "Open", Home said "You haven't joined any
-- channels yet", and clicking Join failed with a duplicate-key error
-- on channel_members_pkey — because the owner row was already there.
-- The messages policies had the same problem indirectly, because
-- their EXISTS subqueries also read channel_members.
--
-- Fix: a SECURITY DEFINER helper function. Inside a security-definer
-- function, RLS is bypassed — it runs as the function owner
-- (postgres) — so the membership lookup actually sees the rows.
-- The policies then call the helper instead of running the
-- self-referencing subquery. Nothing about WHO may read or write
-- changes; only HOW the check is performed.
--
-- How to apply: in the Supabase dashboard, open the SQL Editor,
-- paste this whole file, and press Run. It must run AFTER
-- 0001_init.sql. Safe to re-run: `create or replace` and
-- `drop policy if exists` guards make it idempotent.
--
-- NOTE: this migration does NOT enable Realtime. Enable it
-- separately in Database -> Replication for `messages` and
-- `dm_messages` (see README).

-- ---------------------------------------------------------------------------
-- Helper: is the calling user a member of this channel?
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER so the lookup runs as postgres and bypasses RLS —
-- that is the whole point: a policy that asks "am I a member?" cannot
-- answer itself by querying the table the policy guards.
-- STABLE: same inputs give the same answer within one query.
-- search_path is locked to empty and every name is schema-qualified,
-- so a malicious search_path cannot redirect the lookup to a
-- different table (search_path hijacking).
create or replace function public.is_channel_member(p_channel_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.channel_members
    where channel_id = p_channel_id
      and user_id = auth.uid()
  );
$$;

-- Least privilege: only signed-in users may call it. (An anonymous
-- caller would get auth.uid() = null and the answer is always false,
-- but there is no reason to expose the function at all.)
revoke execute on function public.is_channel_member(uuid) from public;
grant execute on function public.is_channel_member(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Channel members: members can see who else is in their channels.
-- Same rule as before — only the check is now done via the helper.
-- ---------------------------------------------------------------------------
drop policy if exists "members see channel membership" on public.channel_members;
create policy "members see channel membership"
  on public.channel_members for select
  to authenticated
  using (public.is_channel_member(channel_members.channel_id));

-- ---------------------------------------------------------------------------
-- Messages: ONLY members of the channel can read its messages or post.
-- Same rule as before — only the check is now done via the helper.
-- ---------------------------------------------------------------------------
drop policy if exists "members read channel messages" on public.messages;
create policy "members read channel messages"
  on public.messages for select
  to authenticated
  using (public.is_channel_member(messages.channel_id));

drop policy if exists "members post channel messages" on public.messages;
create policy "members post channel messages"
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = author_id
    and public.is_channel_member(messages.channel_id)
  );
