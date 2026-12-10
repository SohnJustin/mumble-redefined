"use client";

import { useEffect, useRef } from "react";
import { displayNameFor, formatMessageTime } from "@/lib/supabase/helpers";
import type { DmMessageWithAuthor, MessageWithAuthor } from "@/lib/supabase/types";

type ChatMessage = MessageWithAuthor | DmMessageWithAuthor;

export default function MessageList({
  messages,
  currentUserId,
  emptyText = "No messages yet — say hello!",
}: {
  messages: ChatMessage[];
  currentUserId: string | null;
  emptyText?: string;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view when messages arrive.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  if (messages.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
        {emptyText}
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3 px-4 py-4">
      {messages.map((message) => {
        const mine = currentUserId !== null && message.author_id === currentUserId;
        return (
          <li key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 ${
                mine
                  ? "rounded-br-sm bg-indigo-600 text-white"
                  : "rounded-bl-sm bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
              }`}
            >
              {!mine && (
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {displayNameFor(message.author)}
                </p>
              )}
              <p className="mt-0.5 text-[15px] leading-6 break-words whitespace-pre-wrap">
                {message.content}
              </p>
              <p
                className={`mt-1 text-right text-[11px] ${
                  mine ? "text-indigo-200" : "text-zinc-400 dark:text-zinc-500"
                }`}
              >
                {formatMessageTime(message.created_at)}
              </p>
            </div>
          </li>
        );
      })}
      <div ref={bottomRef} />
    </ul>
  );
}
