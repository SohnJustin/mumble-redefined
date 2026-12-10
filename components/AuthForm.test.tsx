import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import AuthForm from "./AuthForm";

const signUp = vi.fn();
const insert = vi.fn();
const refreshProfile = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  getSupabase: () => ({
    auth: { signUp },
    from: () => ({ insert }),
  }),
}));

vi.mock("./AuthProvider", () => ({
  useAuth: () => ({
    user: null,
    profile: null,
    signOut: vi.fn(),
    refreshProfile,
  }),
}));

async function submitSignup() {
  render(<AuthForm />);
  fireEvent.click(screen.getByRole("tab", { name: "Sign up" }));
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "test@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "password123" },
  });
  fireEvent.change(screen.getByLabelText("Username"), {
    target: { value: "testuser" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

describe("AuthForm signup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Vitest runs with globals off, so Testing Library's automatic
  // cleanup never hooks in — unmount each render ourselves.
  afterEach(() => cleanup());

  it("shows the check-email notice and skips the profile insert when signUp returns no session", async () => {
    signUp.mockResolvedValue({
      data: { user: { id: "user-1" }, session: null },
      error: null,
    });
    insert.mockResolvedValue({ error: null });

    await submitSignup();

    await waitFor(() =>
      expect(
        screen.getByText("Check your email to confirm your account, then log in."),
      ).toBeTruthy(),
    );
    expect(insert).not.toHaveBeenCalled();
  });

  it("creates the profile when signUp returns a session", async () => {
    signUp.mockResolvedValue({
      data: {
        user: { id: "user-1" },
        session: { user: { id: "user-1" } },
      },
      error: null,
    });
    insert.mockResolvedValue({ error: null });

    await submitSignup();

    await waitFor(() =>
      expect(
        screen.getByText("Account created — welcome to Mumble 2.0!"),
      ).toBeTruthy(),
    );
    expect(insert).toHaveBeenCalledWith({
      id: "user-1",
      username: "testuser",
      display_name: null,
      avatar_url: null,
    });
  });
});
