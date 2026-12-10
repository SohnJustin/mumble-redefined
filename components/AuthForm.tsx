"use client";

import { useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { normalizeUsername, validateUsername } from "@/lib/supabase/helpers";
import { useAuth } from "./AuthProvider";

/**
 * Email + password sign-up / log-in via Supabase Auth.
 * On sign-up a profile row is created in public.profiles (see the
 * migration) — the app never invents profile data.
 */
export default function AuthForm() {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const supabase = getSupabase();
    if (!supabase) {
      setError("Supabase is not configured yet. See the setup notice above.");
      return;
    }
    if (mode === "signup") {
      const usernameError = validateUsername(username);
      if (usernameError) {
        setError(usernameError);
        return;
      }
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) throw signUpError;
        // With email confirmation on, signUp returns the user but NO
        // session until they click the link in the email. Check the
        // session, not the user: without a session the profile insert
        // below runs with no auth.uid(), RLS rejects it, and the user
        // sees an error instead of "check your email".
        if (!data.session) {
          setNotice("Check your email to confirm your account, then log in.");
          return;
        }
        const newUser = data.user;
        if (!newUser) {
          setNotice("Check your email to confirm your account, then log in.");
          return;
        }
        // Create the profile row for the new user. RLS allows a user to
        // insert only their own profile row (auth.uid() = id).
        const { error: profileError } = await supabase.from("profiles").insert({
          id: newUser.id,
          username: normalizeUsername(username),
          display_name: displayName.trim() || null,
          avatar_url: null,
        });
        if (profileError) throw profileError;
        await refreshProfile();
        setNotice("Account created — welcome to Mumble 2.0!");
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
        setNotice("Signed in.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  if (user) {
    return (
      <div className="rounded-2xl border border-zinc-200 p-6 dark:border-zinc-800">
        <h2 className="text-lg font-semibold">Signed in</h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {profile ? (
            <>
              {profile.display_name ?? `@${profile.username}`} (@{profile.username})
              <br />
            </>
          ) : null}
          {user.email}
        </p>
        <button
          type="button"
          onClick={signOut}
          className="mt-4 min-h-12 rounded-full border border-zinc-300 px-5 text-sm font-medium dark:border-zinc-700"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-zinc-200 p-6 dark:border-zinc-800">
      <div className="flex gap-2" role="tablist" aria-label="Sign in or sign up">
        {(["login", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-11 flex-1 rounded-full text-sm font-semibold ${
              mode === m
                ? "bg-indigo-600 text-white"
                : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            }`}
          >
            {m === "login" ? "Log in" : "Sign up"}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            className="min-h-12 rounded-xl border border-zinc-300 px-3 font-normal outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-900"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Password
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            className="min-h-12 rounded-xl border border-zinc-300 px-3 font-normal outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-900"
          />
        </label>
        {mode === "signup" ? (
          <>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Username
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                placeholder="e.g. justin"
                className="min-h-12 rounded-xl border border-zinc-300 px-3 font-normal outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-900"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Display name <span className="font-normal text-zinc-500">(optional)</span>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                autoComplete="name"
                placeholder="e.g. Justin Sohn"
                className="min-h-12 rounded-xl border border-zinc-300 px-3 font-normal outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-900"
              />
            </label>
          </>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="text-sm text-green-700 dark:text-green-400">
            {notice}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={busy}
          className="mt-1 min-h-12 rounded-full bg-indigo-600 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
        </button>
      </form>
    </div>
  );
}
