"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { canAccessChannel, isUniqueViolation, readableErrorMessage, validateChannelName } from "@/lib/supabase/helpers";
import type { Channel, ChannelMember } from "@/lib/supabase/types";
import { useAuth } from "@/components/AuthProvider";
import SetupNotice from "@/components/SetupNotice";

export default function ChannelsPage() {
  const { user, loading } = useAuth();
  const configured = isSupabaseConfigured();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [memberships, setMemberships] = useState<ChannelMember[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { data } = await supabase
      .from("channels")
      .select("*")
      .order("created_at", { ascending: true });
    setChannels((data as Channel[]) ?? []);
    if (user) {
      const { data: members } = await supabase
        .from("channel_members")
        .select("*")
        .eq("user_id", user.id);
      setMemberships((members as ChannelMember[]) ?? []);
    }
  }, [user]);

  useEffect(() => {
    if (configured) load();
  }, [configured, load]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const nameError = validateChannelName(name);
    if (nameError) {
      setError(nameError);
      return;
    }
    const supabase = getSupabase();
    if (!supabase || !user) {
      setError("Log in to create a channel.");
      return;
    }
    setBusy(true);
    try {
      const { data, error: insertError } = await supabase
        .from("channels")
        .insert({ name: name.trim(), description: description.trim() || null, owner_id: user.id })
        .select()
        .single();
      if (insertError) throw insertError;
      // The creator joins as owner.
      const { error: memberError } = await supabase.from("channel_members").insert({
        channel_id: (data as Channel).id,
        user_id: user.id,
        role: "owner",
      });
      if (memberError) throw memberError;
      setName("");
      setDescription("");
      setNotice(`Channel #${name.trim()} created.`);
      await load();
    } catch (err) {
      setError(readableErrorMessage(err, "Could not create the channel."));
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin(channelId: string) {
    const supabase = getSupabase();
    if (!supabase || !user) return;
    setError(null);
    const { error: joinError } = await supabase
      .from("channel_members")
      .insert({ channel_id: channelId, user_id: user.id, role: "member" });
    if (joinError) {
      // A unique violation means the membership row already exists —
      // e.g. the channel creator is inserted as owner at creation
      // time. That is "already a member", not a failure: reload and
      // show the channel as joined instead of an error.
      if (isUniqueViolation(joinError)) {
        await load();
        return;
      }
      setError(readableErrorMessage(joinError, "Could not join the channel."));
      return;
    }
    await load();
  }

  if (!configured) {
    return (
      <div className="px-4 py-6">
        <SetupNotice />
      </div>
    );
  }
  if (loading) return <p className="px-4 py-10 text-center text-sm text-zinc-500">Loading…</p>;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="text-2xl font-bold tracking-tight">Channels</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Browse every channel, join the ones you like, or create your own.
      </p>

      {user ? (
        <form onSubmit={handleCreate} className="mt-6 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
          <h2 className="font-semibold">Create a channel</h2>
          <div className="mt-3 flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. general"
                maxLength={50}
                className="min-h-12 rounded-xl border border-zinc-300 px-3 font-normal outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-900"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Description <span className="font-normal text-zinc-500">(optional)</span>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this channel about?"
                className="min-h-12 rounded-xl border border-zinc-300 px-3 font-normal outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-900"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-12 rounded-full bg-indigo-600 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Creating…" : "Create channel"}
            </button>
          </div>
        </form>
      ) : (
        <p className="mt-6 rounded-2xl border border-zinc-200 p-4 text-sm dark:border-zinc-800">
          <Link href="/auth" className="font-medium text-indigo-600 underline dark:text-indigo-400">
            Log in
          </Link>{" "}
          to join or create channels.
        </p>
      )}

      {error ? (
        <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>
      ) : null}
      {notice ? (
        <p role="status" className="mt-4 text-sm text-green-700 dark:text-green-400">{notice}</p>
      ) : null}

      <ul className="mt-6 flex flex-col gap-3">
        {channels.map((channel) => {
          const joined = user ? canAccessChannel(channel.id, memberships) : false;
          return (
            <li
              key={channel.id}
              className="flex items-center gap-3 rounded-2xl border border-zinc-200 px-4 py-3 dark:border-zinc-800"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold"># {channel.name}</p>
                {channel.description ? (
                  <p className="truncate text-sm text-zinc-500">{channel.description}</p>
                ) : null}
              </div>
              {joined ? (
                <Link
                  href={`/channels/${channel.id}`}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white"
                >
                  Open
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={!user}
                  onClick={() => handleJoin(channel.id)}
                  className="min-h-11 shrink-0 rounded-full border border-zinc-300 px-4 text-sm font-medium disabled:opacity-50 dark:border-zinc-700"
                >
                  Join
                </button>
              )}
            </li>
          );
        })}
        {channels.length === 0 ? (
          <li className="rounded-2xl border border-zinc-200 p-6 text-center text-sm text-zinc-500 dark:border-zinc-800">
            No channels yet — create the first one above.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
