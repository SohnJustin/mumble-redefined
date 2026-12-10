"use client";

import { useState, type FormEvent } from "react";
import { validateMessageContent } from "@/lib/supabase/helpers";

/**
 * Chat composer, fixed at the bottom of the chat view above the
 * bottom nav. Large (min 48px) send button for thumb use.
 */
export default function MessageComposer({
  onSend,
  disabled = false,
  placeholder = "Message…",
}: {
  onSend: (content: string) => Promise<void>;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const validationError = validateMessageContent(content);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSending(true);
    try {
      await onSend(content.trim());
      setContent("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="border-t border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <label htmlFor="message-composer" className="sr-only">
          Message
        </label>
        <input
          id="message-composer"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={placeholder}
          disabled={disabled || sending}
          autoComplete="off"
          maxLength={2000}
          className="min-h-12 flex-1 rounded-full border border-zinc-300 bg-white px-4 text-[15px] text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <button
          type="submit"
          disabled={disabled || sending}
          className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          {sending ? "…" : "Send"}
        </button>
      </div>
      {error ? (
        <p role="alert" className="mx-auto mt-2 max-w-3xl text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </form>
  );
}
