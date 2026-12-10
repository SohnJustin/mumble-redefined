import Link from "next/link";

/**
 * Shown whenever Supabase is not configured (no URL / anon key in
 * .env.local). The app never crashes in this state — it explains what
 * to do and links to the setup docs in the README.
 */
export default function SetupNotice() {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-amber-300 bg-amber-50 p-6 text-left dark:border-amber-800 dark:bg-amber-950">
      <h2 className="text-lg font-semibold text-amber-900 dark:text-amber-100">
        Set up Supabase to start chatting
      </h2>
      <p className="mt-2 text-sm leading-6 text-amber-800 dark:text-amber-200">
        Mumble 2.0 stores accounts, channels, and messages in Supabase, but
        no Supabase project is connected yet. That is expected on a fresh
        checkout — nothing is broken.
      </p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-amber-800 dark:text-amber-200">
        <li>
          Create a free project at{" "}
          <a
            className="font-medium underline"
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noreferrer"
          >
            supabase.com/dashboard
          </a>
          .
        </li>
        <li>
          In the Supabase SQL Editor, run{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900">
            supabase/migrations/0001_init.sql
          </code>
          .
        </li>
        <li>
          Copy <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900">.env.example</code> to{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900">.env.local</code> and
          paste in your Project URL and anon key.
        </li>
        <li>Restart the dev server and sign up.</li>
      </ol>
      <p className="mt-4 text-sm">
        <Link className="font-medium text-indigo-600 underline dark:text-indigo-400" href="/auth">
          Go to sign-in anyway
        </Link>{" "}
        <span className="text-zinc-500">(it will show the same notice)</span>
      </p>
    </div>
  );
}
