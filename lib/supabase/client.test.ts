import { describe, expect, it } from "vitest";
import { isSupabaseConfigured } from "../supabase/client";

/**
 * The client module reads env vars at import time. Vitest runs with no
 * NEXT_PUBLIC_SUPABASE_* vars set, so the app must report "not
 * configured" rather than crash — that is the fresh-checkout state.
 */
describe("isSupabaseConfigured", () => {
  it("is false when no Supabase env vars are set", () => {
    expect(isSupabaseConfigured()).toBe(false);
  });
});
