"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  displayNameFor,
  findDmConversation,
  otherDmParticipant,
} from "@/lib/supabase/helpers";
import type { DmConversation, Profile } from "@/lib/supabase/types";
import { useAuth } from "@/components/AuthProvider";
import SetupNotice from "@/components/SetupNotice";

export default function DmListPage() {
  const { user, loading } = useAuth();
  const configured = isSupabaseConfigured();
  const [conversations, setConversations] = useState<DmConversation[]>([]);
  const [profilesById, setProfilesById] = useState<Record<string, Profile>>({});
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Profile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !user) return;
    const { data } = await supabase
      .from("dm_conversations")
      .select("*")
      .or(`participant_a.eq.${user.id},participant_b.eq.${user.id}`)
      .order("created_at", { ascending: false });
    const convos = (data as DmConversation[]) ?? [];
    setConversations(convos);
    const otherIds = convos
      .map((c) => otherDmParticipant(c, user.id))
      .filter((id): id is string => id !== null);
    if (otherIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("*")
        .in("id", otherIds);
      const map: Record<string, Profile> = {};
      for (const p of (profiles as Profile[]) ?? []) map[p.id] = p;
      setProfilesById(map);
    }
  }, [user]);

  useEffect(() => {
    if (configured && user) load();
  }, [configured, user, load]);

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const supabase = getSupabase();
    if (!supabase || !user) return;
    const query = search.trim().toLowerCase();
    if (query.length < 2) {
      setError("Type at least 2 characters to search for someone.");
      return;
    }
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .ilike("username", `%${query}%`)
      .neq("id", user.id)
      .limit(10);
    setResults((data as Profile[]) ?? []);
  }

  async function handleStartDm(other: Profile) {
    const supabase = getSupabase();
    if (!supabase || !user) return;
    setBusy(true);
    setError(null);
    try {
      const existing = findDmConversation(conversations, user.id, other.id);
      if (existing) {
        window.location.href = `/dm/${existing.id}`;
        return;
      }
      // Store participants in a fixed order (smaller uuid first) so the
      // pair is unique — matches the unique constraint in the migration.
      const [a, b] = [user.id, other.id].sort();
      const { data, error: insertError } = await supabase
        .from("dm_conversations")
        .insert({ participant_a: a, participant_b: b })
        .select()
        .single();
      if (insertError) throw insertError;
      window.location.href = `/dm/${(data as DmConversation).id}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the DM.");
    } finally {
      setBusy(false);
    }
  }

  if (!configured) {
    return (
      <div className="px-4 py-6">
        <SetupNotice />
      </div>
    );
  }
  if (loading) return <p className="px-4 py-10 text-center text-sm text-zinc-500">Loading…</p>;
  if (!user) {
    return (
      <div className="px-4 py-10 text-center">
        <p className="text-[15px]">Log in to send direct messages.</p>
        <Link
          href="/auth"
          className="mt-4 inline-flex min-h-12 items-center rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white"
        >
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="text-2xl font-bold tracking-tight">Direct messages</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Private conversations — only you and the other person can read them.
      </p>

      <form onSubmit={handleSearch} className="mt-6 flex gap-2">
        <label htmlFor="dm-search" className="sr-only">
          Search users by username
        </label>
        <input
          id="dm-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search users by username…"
          className="min-h-12 flex-1 rounded-full border border-zinc-300 px-4 text-[15px] outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="submit"
          className="min-h-12 shrink-0 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white"
        >
          Search
        </button>
      </form>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>
      ) : null}
      {results.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-2">
          {results.map((person) => (
            <li
              key={person.id}
              className="flex items-center gap-3 rounded-2xl border border-zinc-200 px-4 py-3 dark:border-zinc-800"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{displayNameFor(person)}</span>
                <span className="block text-sm text-zinc-500">@{person.username}</span>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStartDm(person)}
                className="min-h-11 shrink-0 rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                Message
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <h2 className="mt-8 font-semibold">Your conversations</h2>
      <ul className="mt-3 flex flex-col gap-3">
        {conversations.map((convo) => {
          const otherId = otherDmParticipant(convo, user.id);
          const other = otherId ? profilesById[otherId] : undefined;
          return (
            <li key={convo.id}>
              <Link
                href={`/dm/${convo.id}`}
                className="block min-h-14 rounded-2xl border border-zinc-200 px-4 py-3 hover:border-indigo-300 dark:border-zinc-800 dark:hover:border-indigo-700"
              >
                <span className="block font-semibold">
                  {other ? displayNameFor(other) : "Direct message"}
                </span>
                {other ? (
                  <span className="block text-sm text-zinc-500">@{other.username}</span>
                ) : null}
              </Link>
            </li>
          );
        })}
        {conversations.length === 0 ? (
          <li className="rounded-2xl border border-zinc-200 p-6 text-center text-sm text-zinc-500 dark:border-zinc-800">
            No conversations yet — search for someone above to start one.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
