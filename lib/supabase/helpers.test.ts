import { describe, expect, it } from "vitest";
import {
  canAccessChannel,
  canDeleteChannel,
  displayNameFor,
  findDmConversation,
  formatMessageTime,
  isDmParticipant,
  isUniqueViolation,
  normalizeUsername,
  otherDmParticipant,
  readableErrorMessage,
  sortMessagesOldestFirst,
  validateChannelName,
  validateMessageContent,
  validateUsername,
} from "../supabase/helpers";
import type { Channel, DmConversation } from "../supabase/types";

const channel = (overrides: Partial<Channel> = {}): Channel => ({
  id: "channel-1",
  name: "general",
  description: null,
  owner_id: "owner-1",
  created_at: "2026-12-09T10:00:00.000Z",
  ...overrides,
});

const dm = (overrides: Partial<DmConversation> = {}): DmConversation => ({
  id: "dm-1",
  participant_a: "user-a",
  participant_b: "user-b",
  created_at: "2026-12-09T10:00:00.000Z",
  ...overrides,
});

describe("canDeleteChannel — only the owner can delete", () => {
  it("allows the owner", () => {
    expect(canDeleteChannel(channel(), "owner-1")).toBe(true);
  });

  it("denies another member", () => {
    expect(canDeleteChannel(channel(), "someone-else")).toBe(false);
  });

  it("denies anonymous users", () => {
    expect(canDeleteChannel(channel(), null)).toBe(false);
  });
});

describe("canAccessChannel — only members can read/post", () => {
  it("allows a member", () => {
    expect(canAccessChannel("c1", [{ channel_id: "c1" }, { channel_id: "c2" }])).toBe(true);
  });

  it("denies a non-member", () => {
    expect(canAccessChannel("c3", [{ channel_id: "c1" }])).toBe(false);
  });

  it("denies when there are no memberships", () => {
    expect(canAccessChannel("c1", [])).toBe(false);
  });
});

describe("DM participant checks", () => {
  it("both participants can access, strangers cannot", () => {
    expect(isDmParticipant(dm(), "user-a")).toBe(true);
    expect(isDmParticipant(dm(), "user-b")).toBe(true);
    expect(isDmParticipant(dm(), "user-c")).toBe(false);
    expect(isDmParticipant(dm(), null)).toBe(false);
  });

  it("otherDmParticipant returns the other side", () => {
    expect(otherDmParticipant(dm(), "user-a")).toBe("user-b");
    expect(otherDmParticipant(dm(), "user-b")).toBe("user-a");
    expect(otherDmParticipant(dm(), "user-c")).toBeNull();
  });

  it("findDmConversation finds a DM regardless of participant order", () => {
    const convos = [dm({ id: "dm-1" }), dm({ id: "dm-2", participant_a: "x", participant_b: "y" })];
    expect(findDmConversation(convos, "user-b", "user-a")?.id).toBe("dm-1");
    expect(findDmConversation(convos, "user-a", "user-c")).toBeUndefined();
  });
});

describe("validateChannelName", () => {
  it("accepts a normal name", () => {
    expect(validateChannelName("general")).toBeNull();
    expect(validateChannelName("  study-group  ")).toBeNull();
  });

  it("rejects empty, too-long, and invalid names", () => {
    expect(validateChannelName("   ")).toMatch(/required/);
    expect(validateChannelName("a".repeat(51))).toMatch(/50 characters/);
    expect(validateChannelName("bad/name!")).toMatch(/only contain/);
  });
});

describe("validateMessageContent", () => {
  it("accepts normal messages and rejects empty / over-long ones", () => {
    expect(validateMessageContent("hello")).toBeNull();
    expect(validateMessageContent("   ")).toMatch(/empty/);
    expect(validateMessageContent("x".repeat(2001))).toMatch(/2000/);
  });
});

describe("validateUsername / normalizeUsername", () => {
  it("normalizes case and strips invalid characters", () => {
    expect(normalizeUsername("  Justin_Sohn1 ")).toBe("justin_sohn1");
    expect(normalizeUsername("justin!sohn")).toBe("justinsohn");
  });

  it("rejects short usernames and ones with invalid characters", () => {
    expect(validateUsername("ab")).toMatch(/at least 3/);
    expect(validateUsername("a".repeat(31))).toMatch(/30 characters/);
    expect(validateUsername("justin!")).toMatch(/only contain/);
    expect(validateUsername("justin_sohn")).toBeNull();
  });
});

describe("formatMessageTime", () => {
  const now = new Date("2026-12-09T15:30:00");

  it("shows just the time for today", () => {
    expect(formatMessageTime("2026-12-09T10:42:00", now)).toBe("10:42 AM");
  });

  it("labels yesterday", () => {
    expect(formatMessageTime("2026-12-08T22:15:00", now)).toBe("Yesterday, 10:15 PM");
  });

  it("shows month and day for older messages", () => {
    expect(formatMessageTime("2026-12-03T09:05:00", now)).toBe("Dec 3, 9:05 AM");
  });

  it("returns empty string for an invalid timestamp", () => {
    expect(formatMessageTime("not-a-date", now)).toBe("");
  });
});

describe("displayNameFor", () => {
  it("prefers display name, falls back to @username, then Unknown user", () => {
    expect(displayNameFor({ display_name: "Justin Sohn", username: "justin" })).toBe("Justin Sohn");
    expect(displayNameFor({ display_name: "  ", username: "justin" })).toBe("@justin");
    expect(displayNameFor({ display_name: null, username: "justin" })).toBe("@justin");
    expect(displayNameFor(null)).toBe("Unknown user");
  });
});

describe("isUniqueViolation — 23505 means the row already exists", () => {
  it("detects a Postgres unique-violation error", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(
      isUniqueViolation({
        message: 'duplicate key value violates unique constraint "channel_members_pkey"',
        code: "23505",
      }),
    ).toBe(true);
  });

  it("rejects other error codes and non-error values", () => {
    expect(isUniqueViolation({ code: "42501" })).toBe(false);
    expect(isUniqueViolation({ code: "PGRST205" })).toBe(false);
    expect(isUniqueViolation(new Error("something broke"))).toBe(false);
    expect(isUniqueViolation("23505")).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
  });
});

describe("readableErrorMessage — show the real reason, not a bare fallback", () => {
  it("shows a plain Error's message", () => {
    expect(readableErrorMessage(new Error("new row violates RLS"), "Could not create.")).toBe(
      "new row violates RLS",
    );
  });

  it("includes the Postgres code and details when present", () => {
    const err = {
      message: "Could not find the table 'public.channels' in the schema cache",
      code: "PGRST205",
      details: null,
      hint: null,
    };
    expect(readableErrorMessage(err, "Could not create.")).toBe(
      "Could not find the table 'public.channels' in the schema cache [PGRST205]",
    );
    const withDetails = {
      message: 'duplicate key value violates unique constraint "channel_members_pkey"',
      code: "23505",
      details: "Key (channel_id, user_id)=(x, y) already exists.",
    };
    expect(readableErrorMessage(withDetails, "Could not join.")).toContain("23505");
    expect(readableErrorMessage(withDetails, "Could not join.")).toContain("already exists");
  });

  it("falls back gracefully when the value carries no detail", () => {
    expect(readableErrorMessage(null, "Could not create.")).toBe("Could not create.");
    expect(readableErrorMessage(undefined, "Could not create.")).toBe("Could not create.");
    expect(readableErrorMessage(new Error("   "), "Could not create.")).toBe("Could not create.");
  });

  it("stringifies a non-Error value instead of swallowing it", () => {
    expect(readableErrorMessage("weird failure", "Could not create.")).toBe(
      "Could not create. (weird failure)",
    );
    expect(readableErrorMessage({ code: "23505" }, "Could not join.")).toContain("23505");
  });
});

describe("sortMessagesOldestFirst", () => {
  it("orders by created_at and does not mutate the input", () => {
    const input = [
      { id: "b", created_at: "2026-12-09T10:02:00.000Z" },
      { id: "a", created_at: "2026-12-09T10:01:00.000Z" },
      { id: "c", created_at: "2026-12-09T10:03:00.000Z" },
    ];
    const sorted = sortMessagesOldestFirst(input);
    expect(sorted.map((m) => m.id)).toEqual(["a", "b", "c"]);
    expect(input[0].id).toBe("b");
  });
});
