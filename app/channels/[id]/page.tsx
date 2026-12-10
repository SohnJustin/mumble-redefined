"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  canDeleteChannel,
  sortMessagesOldestFirst,
} from "@/lib/supabase/helpers";
import type { Channel, ChannelMember, MessageWithAuthor } from "@/lib/supabase/types";
import { useAuth } from "@/components/AuthProvider";
import MessageList from "@/components/MessageList";
import MessageComposer from "@/components/MessageComposer";
import SetupNotice from "@/components/SetupNotice";

const HISTORY_LIMIT = 100;

export default function ChannelChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { user, loading } = useAuth();
  const configured = isSupabaseConfigured();
  const [channel, setChannel] = useState<Channel | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [messages, setMessages] = useState<MessageWithAuthor[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const channelRef = useRef<Channel | null>(null);
  channelRef.current = channel;

  // Load channel + membership + history.
  useEffect(() => {
    if (!configured || !user) return;
    const supabase = getSupabase();
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      const { data: channelData } = await supabase
        .from("channels")
        .select("*")
        .eq("id", id)
        .single();
      if (cancelled) return;
      if (!channelData) {
        setNotFound(true);
        return;
      }
      setChannel(channelData as Channel);
      const { data: membership } = await supabase
        .from("channel_members")
        .select("*")
        .eq("channel_id", id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      const member = (membership as ChannelMember | null) !== null;
      setIsMember(member);
      if (!member) return;
      // RLS guarantees only members can read these rows.
      const { data: history } = await supabase
        .from("messages")
        .select("*, author:profiles(id, username, display_name, avatar_url)")
        .eq("channel_id", id)
        .order("created_at", { ascending: true })
        .limit(HISTORY_LIMIT);
      if (!cancelled) {
        setMessages(sortMessagesOldestFirst((history as MessageWithAuthor[]) ?? []));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [configured, user, id]);

  // Realtime: subscribe to new messages in this channel only.
  useEffect(() => {
    if (!configured || !user || !isMember) return;
    const supabase = getSupabase();
    if (!supabase) return;
    const realtimeChannel = supabase
      .channel(`messages:channel:${id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `channel_id=eq.${id}` },
        async (payload) => {
          const inserted = payload.new as MessageWithAuthor;
          // Fetch the author's profile for display.
          const { data: author } = await supabase
            .from("profiles")
            .select("id, username, display_name, avatar_url")
            .eq("id", inserted.author_id)
            .single();
          setMessages((prev) => {
            if (prev.some((m) => m.id === inserted.id)) return prev;
            return sortMessagesOldestFirst([
              ...prev,
              { ...inserted, author: (author as MessageWithAuthor["author"]) ?? null },
            ]);
          });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(realtimeChannel);
    };
  }, [configured, user, isMember, id]);

  const handleSend = useCallback(
    async (content: string) => {
      const supabase = getSupabase();
      if (!supabase || !user) throw new Error("Log in to send messages.");
      const { error: insertError } = await supabase.from("messages").insert({
        channel_id: id,
        author_id: user.id,
        content,
      });
      if (insertError) throw new Error(insertError.message);
      // The Realtime subscription delivers the new row; no local echo needed.
    },
    [user, id],
  );

  async function handleJoin() {
    const supabase = getSupabase();
    if (!supabase || !user) return;
    const { error: joinError } = await supabase
      .from("channel_members")
      .insert({ channel_id: id, user_id: user.id, role: "member" });
    if (joinError) {
      setError(joinError.message);
      return;
    }
    setIsMember(true);
  }

  async function handleDelete() {
    if (!channel || !canDeleteChannel(channel, user?.id ?? null)) return;
    if (!window.confirm(`Delete #${channel.name}? This cannot be undone.`)) return;
    const supabase = getSupabase();
    if (!supabase) return;
    setDeleting(true);
    const { error: deleteError } = await supabase
      .from("channels")
      .delete()
      .eq("id", channel.id);
    setDeleting(false);
    if (deleteError) {
      // RLS rejects the delete server-side if the user is not the owner.
      setError(deleteError.message);
      return;
    }
    router.push("/channels");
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
        <p className="text-[15px]">Log in to read and send messages.</p>
        <a
          href="/auth"
          className="mt-4 inline-flex min-h-12 items-center rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white"
        >
          Log in
        </a>
      </div>
    );
  }
  if (notFound) return <p className="px-4 py-10 text-center text-sm">Channel not found.</p>;
  if (!channel) return <p className="px-4 py-10 text-center text-sm text-zinc-500">Loading…</p>;

  const iAmOwner = canDeleteChannel(channel, user.id);

  return (
    <div className="flex h-dvh flex-col md:h-screen">
      <header className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => router.push("/channels")}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-lg md:hidden"
          aria-label="Back to channels"
        >
          ←
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold"># {channel.name}</h1>
          {channel.description ? (
            <p className="truncate text-sm text-zinc-500">{channel.description}</p>
          ) : null}
        </div>
        {iAmOwner ? (
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="min-h-11 shrink-0 rounded-full border border-red-300 px-4 text-sm font-medium text-red-600 disabled:opacity-50 dark:border-red-800 dark:text-red-400"
          >
            {deleting ? "Deleting…" : "Delete"}
          </button>
        ) : null}
      </header>

      {error ? (
        <p role="alert" className="bg-red-50 px-4 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      ) : null}

      {!isMember ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
          <p className="text-[15px]">Join this channel to read and send messages.</p>
          <button
            type="button"
            onClick={handleJoin}
            className="min-h-12 rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white"
          >
            Join #{channel.name}
          </button>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto">
            <MessageList messages={messages} currentUserId={user.id} />
          </div>
          <MessageComposer onSend={handleSend} placeholder={`Message #${channel.name}`} />
        </>
      )}
    </div>
  );
}
