import type { Channel, DmConversation } from "./types";

/**
 * Pure helpers for Mumble 2.0. These contain the client-side rules that
 * mirror the Row Level Security policies in
 * supabase/migrations/0001_init.sql. The database is the real enforcer —
 * RLS rejects forbidden writes even if a client is tampered with — but
 * the UI uses these helpers so forbidden actions are never even offered.
 */

/** Only the channel's owner may delete it (UI rule; RLS enforces it too). */
export function canDeleteChannel(channel: Channel, userId: string | null): boolean {
  if (!userId) return false;
  return channel.owner_id === userId;
}

/** A user may read/post in a channel only when they are a member of it. */
export function canAccessChannel(
  channelId: string,
  memberships: { channel_id: string }[],
): boolean {
  return memberships.some((m) => m.channel_id === channelId);
}

/** A user may read/post in a DM only when they are one of its two participants. */
export function isDmParticipant(conversation: DmConversation, userId: string | null): boolean {
  if (!userId) return false;
  return conversation.participant_a === userId || conversation.participant_b === userId;
}

/** The other person in a DM conversation, or null when the user isn't in it. */
export function otherDmParticipant(
  conversation: DmConversation,
  userId: string | null,
): string | null {
  if (!userId || !isDmParticipant(conversation, userId)) return null;
  return conversation.participant_a === userId
    ? conversation.participant_b
    : conversation.participant_a;
}

/** Find an existing DM between two users, regardless of participant order. */
export function findDmConversation(
  conversations: DmConversation[],
  userA: string,
  userB: string,
): DmConversation | undefined {
  return conversations.find(
    (c) =>
      (c.participant_a === userA && c.participant_b === userB) ||
      (c.participant_a === userB && c.participant_b === userA),
  );
}

/** Channel names: 1–50 chars, letters/numbers/spaces/dashes/underscores. */
export function validateChannelName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "Channel name is required.";
  if (trimmed.length > 50) return "Channel name must be 50 characters or fewer.";
  if (!/^[\w\s-]+$/.test(trimmed)) {
    return "Channel name may only contain letters, numbers, spaces, dashes, and underscores.";
  }
  return null;
}

/** Chat messages: non-empty, max 2000 chars. Returns an error or null. */
export function validateMessageContent(content: string): string | null {
  const trimmed = content.trim();
  if (trimmed.length === 0) return "Message cannot be empty.";
  if (trimmed.length > 2000) return "Message must be 2000 characters or fewer.";
  return null;
}

/** Usernames: 3–30 chars, lowercase letters/numbers/underscores. */
export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
}

export function validateUsername(input: string): string | null {
  const username = normalizeUsername(input);
  if (username.length < 3) return "Username must be at least 3 characters.";
  if (username.length > 30) return "Username must be 30 characters or fewer.";
  if (username !== input.trim().toLowerCase()) {
    return "Username may only contain lowercase letters, numbers, and underscores.";
  }
  return null;
}

/**
 * Short, friendly timestamp for a message, e.g. "10:42 PM" today,
 * "Yesterday, 10:42 PM", or "Dec 3, 10:42 PM" for older messages.
 */
export function formatMessageTime(isoTimestamp: string, now: Date = new Date()): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return "";
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  if (date >= startOfToday) return time;
  if (date >= startOfYesterday) return `Yesterday, ${time}`;
  return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${time}`;
}

/** Display name fallback: display name, then @username, then "Unknown user". */
export function displayNameFor(profile: {
  display_name: string | null;
  username: string;
} | null): string {
  if (!profile) return "Unknown user";
  if (profile.display_name && profile.display_name.trim().length > 0) {
    return profile.display_name;
  }
  return `@${profile.username}`;
}

/** Sort messages oldest-first by created_at (stable on id as a tiebreak). */
export function sortMessagesOldestFirst<T extends { created_at: string; id: string }>(
  messages: T[],
): T[] {
  return [...messages].sort((a, b) => {
    const diff =
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });
}
