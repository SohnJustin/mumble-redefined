"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";

const NAV = [
  { href: "/", label: "Home", icon: "⌂" },
  { href: "/channels", label: "Channels", icon: "#" },
  { href: "/dm", label: "DMs", icon: "✉" },
  { href: "/auth", label: "Account", icon: "○" },
];

/**
 * Mobile-first navigation: a fixed bottom bar with thumb-friendly
 * (min 48px) tap targets on phones. On wide screens the same links
 * render as a sidebar via the layout in app/layout.tsx — this bar is
 * hidden there (md:hidden).
 */
export default function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/95"
    >
      <ul className="grid grid-cols-4">
        {NAV.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  active
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                <span aria-hidden="true" className="text-xl leading-none">
                  {item.icon}
                </span>
                {item.label}
                {item.href === "/auth" && user ? (
                  <span className="sr-only">(signed in)</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
