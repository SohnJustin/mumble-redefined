"use client";

import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  displayNameFor,
  isDmParticipant,
  otherDmParticipant,
  sortMessagesOldestFirst,
} from "@/lib/supabase/helpers";
import type { DmConversation, DmMessageWithAuthor, Profile } from "@/lib/supabase/types";
import { useAuth } from "@/components/AuthProvider";
import MessageList from "@/components/MessageList";
import MessageComposer from "@/components/MessageComposer";
import SetupNotice from "@/components/SetupNotice";

const HISTORY_LIMIT = 100;

export default function DmChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { user, loading } = useAuth();
  const configured = isSupabaseConfigured();
  const [conversation, setConversation] = useState<DmConversation | null>(null);
  const [other, setOther] = useState<Profile | null>(null);
  const [messages, setMessages] = useState<DmMessageWithAuthor[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    if (!configured || !user) return;
    const supabase = getSupabase();
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("dm_conversations")
        .select("*")
        .eq("id", id)
        .single();
      if (cancelled) return;
      if (!data) {
        setNotFound(true);
        return;
      }
      const convo = data as DmConversation;
      // RLS already blocks non-participants from reading this row; the
      // check below is the UI-side mirror of that policy.
      if (!isDmParticipant(convo, user.id)) {
        setForbidden(true);
        return;
      }
      setConversation(convo);
      const otherId = otherDmParticipant(convo, user.id);
      if (otherId) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", otherId)
          .single();
        if (!cancelled) setOther((profile as Profile | null) ?? null);
      }
      const { data: history } = await supabase
        .from("dm_messages")
        .select("*, author:profiles(id, username, display_name, avatar_url)")
        .eq("conversation_id", id)
        .order("created_at", { ascending: true })
        .limit(HISTORY_LIMIT);
      if (!cancelled) {
        setMessages(sortMessagesOldestFirst((history as DmMessageWithAuthor[]) ?? []));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [configured, user, id]);

  // Realtime: new DM messages in this conversation only.
  useEffect(() => {
    if (!configured || !user || !conversation) return;
    const supabase = getSupabase();
    if (!supabase) return;
    const realtimeChannel = supabase
      .channel(`dm_messages:conversation:${id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "dm_messages",
          filter: `conversation_id=eq.${id}`,
        },
        async (payload) => {
          const inserted = payload.new as DmMessageWithAuthor;
          const { data: author } = await supabase
            .from("profiles")
            .select("id, username, display_name, avatar_url")
            .eq("id", inserted.author_id)
            .single();
          setMessages((prev) => {
            if (prev.some((m) => m.id === inserted.id)) return prev;
            return sortMessagesOldestFirst([
              ...prev,
              { ...inserted, author: (author as DmMessageWithAuthor["author"]) ?? null },
            ]);
          });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(realtimeChannel);
    };
  }, [configured, user, conversation, id]);

  const handleSend = useCallback(
    async (content: string) => {
      const supabase = getSupabase();
      if (!supabase || !user) throw new Error("Log in to send messages.");
      const { error: insertError } = await supabase.from("dm_messages").insert({
        conversation_id: id,
        author_id: user.id,
        content,
      });
      if (insertError) throw new Error(insertError.message);
    },
    [user, id],
  );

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
        <p className="text-[15px]">Log in to read direct messages.</p>
        <a
          href="/auth"
          className="mt-4 inline-flex min-h-12 items-center rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white"
        >
          Log in
        </a>
      </div>
    );
  }
  if (notFound) return <p className="px-4 py-10 text-center text-sm">Conversation not found.</p>;
  if (forbidden) {
    return (
      <p className="px-4 py-10 text-center text-sm">
        You are not a participant in this conversation.
      </p>
    );
  }
  if (!conversation) return <p className="px-4 py-10 text-center text-sm text-zinc-500">Loading…</p>;

  return (
    <div className="flex h-dvh flex-col md:h-screen">
      <header className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => router.push("/dm")}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-lg md:hidden"
          aria-label="Back to direct messages"
        >
          ←
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold">
            {other ? displayNameFor(other) : "Direct message"}
          </h1>
          {other ? <p className="truncate text-sm text-zinc-500">@{other.username}</p> : null}
        </div>
      </header>
      <div className="flex-1 overflow-y-auto">
        <MessageList messages={messages} currentUserId={user.id} />
      </div>
      <MessageComposer
        onSend={handleSend}
        placeholder={other ? `Message ${displayNameFor(other)}` : "Message…"}
      />
    </div>
  );
}
