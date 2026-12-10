# Mumble 2.0

> Repo: [SohnJustin/mumble-redefined](https://github.com/SohnJustin/mumble-redefined)
> — the project is Mumble 2.0; the repo is named `mumble-redefined`.

Real-time chat — channels, direct messages, and live messages — built
with **Next.js 15 + TypeScript + Tailwind CSS** (App Router) and
**Supabase** (Postgres, Auth, Realtime, Row Level Security). Mobile-first
and installable as a PWA.

## The story

I built the original Mumble as a school project with a classmate. Working
on it showed me what the app could be — so I am rebuilding it myself as
Mumble 2.0 to expand that vision: the modern stack, a mobile-first
design, proper ownership and security, DMs, and tests from the start.

## Features (V1)

- **Auth** — sign up / log in with email + password via Supabase Auth.
  A profile row is created on sign-up.
- **Channels** — create a channel, browse the public channel list, join
  a channel.
- **Real-time messages** — messages in the open channel arrive live via
  Supabase Realtime; history loads when a channel opens.
- **Channel delete with ownership check** — only the channel's owner sees
  the Delete button, and the database (RLS) rejects the delete for
  anyone else.
- **DMs** — search users by username, start a DM, list conversations,
  real-time DM messages. Only the two participants can read a DM.
- **Mobile-first UI** — bottom navigation bar, thumb-friendly (min 48px)
  tap targets, composer fixed at the bottom of the chat view, sidebar on
  wide screens.
- **PWA** — web manifest + a minimal service worker, so the app is
  installable on a phone home screen.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

## Connecting Supabase (required before chatting)

The app runs without Supabase keys, but it shows a setup notice instead
of chat. To go live:

1. **Create a free project** at
   [supabase.com/dashboard](https://supabase.com/dashboard) → New project
   (free tier is enough).
2. **Apply the schema.** In the Supabase dashboard, open the **SQL
   Editor**, paste the contents of
   `supabase/migrations/0001_init.sql`, and press **Run**. Then do the
   same for `supabase/migrations/0002_channel_member_rls.sql` (it must
   run after 0001). Together they create the `profiles`, `channels`,
   `channel_members`, `messages`, `dm_conversations`, and `dm_messages`
   tables and enable Row Level Security on every table.
3. **Enable Realtime for messages.** In the dashboard go to
   **Database → Replication** and turn on Realtime for the `messages`
   and `dm_messages` tables (or run the commented-out
   `alter publication supabase_realtime ...` lines at the bottom of the
   migration).
4. **Copy your keys.** In **Project Settings → API**, copy the **Project
   URL** and the **anon public key**.
5. **Create `.env.local`:**
   ```bash
   cp .env.example .env.local
   ```
   Paste the URL as `NEXT_PUBLIC_SUPABASE_URL` and the anon key as
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
6. Restart the dev server and sign up.

> Never put the **service_role** key in the app — the anon key is the
> only one the browser should ever see. The service_role key bypasses
> Row Level Security.

## How the pieces work (and what they fix vs. the original Mumble)

### Supabase Auth — short-lived tokens

Signing in returns a **short-lived access token** (default 1 hour) plus
a refresh token. The browser client (`lib/supabase/client.ts`) refreshes
it automatically. The original Mumble stored a **non-expiring JWT**: if
one leaked, it stayed valid forever. Here a leaked token expires within
an hour, and refresh tokens can be revoked from the Supabase dashboard.

### Supabase Realtime — live messages

When a chat view opens, the page subscribes to Postgres changes on the
`messages` table filtered to that channel
(`filter: channel_id=eq.<id>`), and likewise for DMs. Each `INSERT`
arrives as an event and is appended to the message list — no polling,
no page refresh. History is a normal query for the most recent 100
messages when the view opens.

### Row Level Security — the database enforces the rules

Every table has RLS enabled, and each policy in
`supabase/migrations/0001_init.sql` grants the minimum access a feature
needs:

| Rule | Policy |
| --- | --- |
| Only the owner can delete a channel | `only owner deletes channel` (`auth.uid() = owner_id`) |
| Only channel members can read/post messages | `members read/post channel messages` (membership check) |
| Only DM participants can read/post in a DM | `participants read/post dm messages` |
| Profiles readable by signed-in users | `profiles readable by authenticated users` |

This fixes the original Mumble's two data flaws: **cross-channel
message leaks** (there is no policy that lets a user read another
channel's messages) and **delete with no ownership check** (the UI hides
the button via `canDeleteChannel()` in `lib/supabase/helpers.ts`, but
the database is the real enforcer — a tampered client still gets its
`DELETE` rejected by Postgres).

One subtlety, fixed in `0002_channel_member_rls.sql`: the membership
check must not query `channel_members` from inside its own `SELECT`
policy — Postgres applies the same policy to that inner query, so it
can never see a row and members become invisible to themselves. The
check lives in a `SECURITY DEFINER` helper,
`public.is_channel_member()`, which runs as postgres and bypasses RLS
for that one lookup, and the policies call the helper instead.

## Project structure

```
app/
  page.tsx               Home — your joined channels (or setup notice)
  auth/page.tsx          Sign up / log in
  channels/page.tsx      Browse, join, and create channels
  channels/[id]/page.tsx Channel chat: history + Realtime + owner delete
  dm/page.tsx            DM list + search users to start a DM
  dm/[id]/page.tsx       DM chat: history + Realtime
components/
  AuthProvider.tsx       Supabase session + profile, app-wide
  AuthForm.tsx           Email/password sign-up and log-in form
  BottomNav.tsx          Mobile bottom navigation
  MessageList.tsx        Message bubbles with timestamps
  MessageComposer.tsx    Composer fixed at the bottom of a chat
  SetupNotice.tsx        Shown when Supabase is not configured
  ServiceWorkerRegister.tsx  Registers public/sw.js (production only)
lib/supabase/
  client.ts              Supabase client + isSupabaseConfigured()
  types.ts               Database row types
  helpers.ts             Pure helpers: ownership, validation, timestamps
supabase/migrations/
  0001_init.sql          Tables, indexes, RLS policies
  0002_channel_member_rls.sql  Membership RLS fix (SECURITY DEFINER helper)
public/
  manifest.webmanifest   PWA manifest
  icons/                 App icons (SVG + generated PNGs)
  sw.js                  Minimal service worker (icons only)
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest suite (helpers, ownership, formatting) |
| `npm run lint` | ESLint |

CI (`.github/workflows/ci.yml`) runs typecheck + tests + build on every
push to `main` and every pull request.

## Deploying

Deploy to Vercel: import the project from
[SohnJustin/mumble-redefined](https://github.com/SohnJustin/mumble-redefined),
set `NEXT_PUBLIC_SUPABASE_URL`
and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the Vercel dashboard's
environment variables, and deploy. No server secrets are needed — the
anon key is public by design and RLS is what protects the data.
