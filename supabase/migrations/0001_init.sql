-- Mumble 2.0 — initial schema (0001_init.sql)
--
-- How to apply: in the Supabase dashboard, open the SQL Editor,
-- paste this whole file, and press Run. Run it once, on a fresh project.
-- It creates the tables, enables Row Level Security (RLS) on every table,
-- and adds the policies below. If you re-run it, the
-- `if not exists` / `drop policy if exists` guards make it safe.
--
-- What this fixes vs. the original Mumble:
--   1. Non-expiring JWTs  -> Supabase Auth issues short-lived access
--      tokens (default 1 hour) with automatic refresh; a leaked token
--      expires quickly and refresh tokens can be revoked.
--   2. Cross-channel message leaks -> messages are only selectable by
--      members of that channel (see messages policies). There is no
--      policy that lets a user read another channel's messages.
--   3. Delete with no ownership check -> only the channel owner can
--      delete a channel, enforced here in the database, not just the UI.
--      A tampered client cannot bypass this: Postgres rejects the DELETE.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One profile per authenticated user. Created by the app right after
-- sign-up (see app/auth/page.tsx) and readable by any signed-in user
-- so channel members and DM partners can be displayed by name.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.channel_members (
  channel_id uuid not null references public.channels (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(content) >= 1 and char_length(content) <= 2000),
  created_at timestamptz not null default now()
);

-- A DM conversation is exactly two users. participant_a / participant_b
-- are stored in a fixed order (the smaller uuid first) so the pair is
-- unique no matter who started the conversation.
create table if not exists public.dm_conversations (
  id uuid primary key default gen_random_uuid(),
  participant_a uuid not null references public.profiles (id) on delete cascade,
  participant_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (participant_a <> participant_b),
  unique (participant_a, participant_b)
);

create table if not exists public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.dm_conversations (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(content) >= 1 and char_length(content) <= 2000),
  created_at timestamptz not null default now()
);

-- Indexes for the hot queries: message history and membership checks.
create index if not exists messages_channel_created_idx
  on public.messages (channel_id, created_at);
create index if not exists channel_members_user_idx
  on public.channel_members (user_id);
create index if not exists dm_messages_conversation_created_idx
  on public.dm_messages (conversation_id, created_at);
create index if not exists dm_conversations_participant_a_idx
  on public.dm_conversations (participant_a);
create index if not exists dm_conversations_participant_b_idx
  on public.dm_conversations (participant_b);

-- ---------------------------------------------------------------------------
-- Row Level Security — enabled on EVERY table. With RLS on and no policy
-- matching, a query returns nothing / fails. Every policy below is the
-- minimum needed for the V1 features; nothing grants cross-channel or
-- cross-DM access.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.channels enable row level security;
alter table public.channel_members enable row level security;
alter table public.messages enable row level security;
alter table public.dm_conversations enable row level security;
alter table public.dm_messages enable row level security;

-- Profiles: any authenticated user can read profiles (needed to show
-- names/avatars); users can only insert/update their own row.
drop policy if exists "profiles readable by authenticated users" on public.profiles;
create policy "profiles readable by authenticated users"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "users insert own profile" on public.profiles;
create policy "users insert own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Channels: any authenticated user can list channels (to browse and join);
-- only the owner can update or delete a channel.
drop policy if exists "channels readable by authenticated users" on public.channels;
create policy "channels readable by authenticated users"
  on public.channels for select
  to authenticated
  using (true);

drop policy if exists "users create channels" on public.channels;
create policy "users create channels"
  on public.channels for insert
  to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "only owner updates channel" on public.channels;
create policy "only owner updates channel"
  on public.channels for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "only owner deletes channel" on public.channels;
create policy "only owner deletes channel"
  on public.channels for delete
  to authenticated
  using (auth.uid() = owner_id);

-- Channel members: members can see who else is in their channels; a user
-- can join a channel (insert their own membership) and leave it.
drop policy if exists "members see channel membership" on public.channel_members;
create policy "members see channel membership"
  on public.channel_members for select
  to authenticated
  using (
    exists (
      select 1 from public.channel_members m
      where m.channel_id = channel_members.channel_id
        and m.user_id = auth.uid()
    )
  );

drop policy if exists "users join channels" on public.channel_members;
create policy "users join channels"
  on public.channel_members for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "users leave channels" on public.channel_members;
create policy "users leave channels"
  on public.channel_members for delete
  to authenticated
  using (auth.uid() = user_id);

-- Messages: ONLY members of the channel can read its messages or post.
-- This is the policy that closes the old Mumble's cross-channel leak.
drop policy if exists "members read channel messages" on public.messages;
create policy "members read channel messages"
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.channel_members m
      where m.channel_id = messages.channel_id
        and m.user_id = auth.uid()
    )
  );

drop policy if exists "members post channel messages" on public.messages;
create policy "members post channel messages"
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = author_id
    and exists (
      select 1 from public.channel_members m
      where m.channel_id = messages.channel_id
        and m.user_id = auth.uid()
    )
  );

-- DM conversations: only the two participants can see the conversation,
-- and a user can only create a conversation they participate in.
drop policy if exists "participants read dm conversations" on public.dm_conversations;
create policy "participants read dm conversations"
  on public.dm_conversations for select
  to authenticated
  using (auth.uid() = participant_a or auth.uid() = participant_b);

drop policy if exists "users create dm conversations they join" on public.dm_conversations;
create policy "users create dm conversations they join"
  on public.dm_conversations for insert
  to authenticated
  with check (auth.uid() = participant_a or auth.uid() = participant_b);

-- DM messages: only participants of the conversation can read or post.
drop policy if exists "participants read dm messages" on public.dm_messages;
create policy "participants read dm messages"
  on public.dm_messages for select
  to authenticated
  using (
    exists (
      select 1 from public.dm_conversations c
      where c.id = dm_messages.conversation_id
        and (c.participant_a = auth.uid() or c.participant_b = auth.uid())
    )
  );

drop policy if exists "participants post dm messages" on public.dm_messages;
create policy "participants post dm messages"
  on public.dm_messages for insert
  to authenticated
  with check (
    auth.uid() = author_id
    and exists (
      select 1 from public.dm_conversations c
      where c.id = dm_messages.conversation_id
        and (c.participant_a = auth.uid() or c.participant_b = auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Realtime: let clients subscribe to new messages in channels/DMs.
-- (Realtime must also be enabled for these tables in
--  Database -> Replication, or via: alter publication supabase_realtime
--  add table public.messages, public.dm_messages;)
-- ---------------------------------------------------------------------------
-- alter publication supabase_realtime add table public.messages;
-- alter publication supabase_realtime add table public.dm_messages;
