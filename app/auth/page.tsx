"use client";

import AuthForm from "@/components/AuthForm";
import SetupNotice from "@/components/SetupNotice";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export default function AuthPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-6">
      <h1 className="text-2xl font-bold tracking-tight">Account</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Sign up with an email and password, or log back in.
      </p>
      <div className="mt-6 flex flex-col gap-6">
        {!isSupabaseConfigured() ? <SetupNotice /> : null}
        <AuthForm />
      </div>
    </div>
  );
}
