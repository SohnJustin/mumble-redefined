"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import SetupNotice from "@/components/SetupNotice";
import type { Channel } from "@/lib/supabase/types";

export default function Home() {
  const { user, profile, loading } = useAuth();
  const [myChannels, setMyChannels] = useState<Channel[]>([]);
  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!configured || !user) return;
    const supabase = getSupabase();
    if (!supabase) return;
    // Channels the user has joined, via the membership table.
    supabase
      .from("channel_members")
      .select("channel:channels(*)")
      .eq("user_id", user.id)
      .then(({ data }) => {
        const channels = (data ?? [])
          .map((row) => (row as unknown as { channel: Channel | null }).channel)
          .filter((c): c is Channel => c !== null);
        setMyChannels(channels);
      });
  }, [configured, user]);

  if (!configured) {
    return (
      <div className="px-4 py-10 text-center">
        <h1 className="text-2xl font-bold tracking-tight">
          Mumble <span className="text-indigo-600 dark:text-indigo-400">2.0</span>
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          Real-time chat — channels, DMs, and messages — rebuilt from scratch
          on Next.js and Supabase.
        </p>
        <div className="mt-8">
          <SetupNotice />
        </div>
      </div>
    );
  }

  if (loading) {
    return <p className="px-4 py-10 text-center text-sm text-zinc-500">Loading…</p>;
  }

  if (!user) {
    return (
      <div className="px-4 py-10 text-center">
        <h1 className="text-2xl font-bold tracking-tight">
          Mumble <span className="text-indigo-600 dark:text-indigo-400">2.0</span>
        </h1>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-7 text-zinc-600 dark:text-zinc-400">
          Channels, direct messages, and real-time chat. Sign up or log in to
          start talking.
        </p>
        <Link
          href="/auth"
          className="mt-6 inline-flex min-h-12 items-center rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white"
        >
          Log in or sign up
        </Link>
        <p className="mt-4">
          <Link href="/channels" className="text-sm font-medium text-indigo-600 underline dark:text-indigo-400">
            Browse channels
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="px-4 py-6">
      <h1 className="text-2xl font-bold tracking-tight">
        Hi, {profile?.display_name ?? profile?.username ?? "there"}
      </h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Your channels — tap one to jump into the conversation.
      </p>

      {myChannels.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-zinc-200 p-6 text-center dark:border-zinc-800">
          <p className="text-[15px]">You haven&apos;t joined any channels yet.</p>
          <Link
            href="/channels"
            className="mt-4 inline-flex min-h-12 items-center rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white"
          >
            Browse channels
          </Link>
        </div>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {myChannels.map((channel) => (
            <li key={channel.id}>
              <Link
                href={`/channels/${channel.id}`}
                className="block min-h-14 rounded-2xl border border-zinc-200 px-4 py-3 hover:border-indigo-300 dark:border-zinc-800 dark:hover:border-indigo-700"
              >
                <span className="block font-semibold"># {channel.name}</span>
                {channel.description ? (
                  <span className="block truncate text-sm text-zinc-500">{channel.description}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 flex gap-3">
        <Link
          href="/channels"
          className="inline-flex min-h-12 items-center rounded-full border border-zinc-300 px-5 text-sm font-medium dark:border-zinc-700"
        >
          All channels
        </Link>
        <Link
          href="/dm"
          className="inline-flex min-h-12 items-center rounded-full border border-zinc-300 px-5 text-sm font-medium dark:border-zinc-700"
        >
          Direct messages
        </Link>
      </div>
    </div>
  );
}
