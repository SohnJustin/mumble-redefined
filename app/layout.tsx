import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import BottomNav from "@/components/BottomNav";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Mumble 2.0",
  description:
    "Mumble 2.0 — real-time chat rebuilt solo: channels, DMs, and messages on Next.js, Supabase Auth, Realtime, and Row Level Security.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Mumble 2.0",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#4f46e5",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const SIDEBAR_LINKS = [
  { href: "/", label: "Home" },
  { href: "/channels", label: "Channels" },
  { href: "/dm", label: "Direct messages" },
  { href: "/auth", label: "Account" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <AuthProvider>
          <ServiceWorkerRegister />
          <div className="mx-auto flex min-h-dvh w-full max-w-6xl">
            {/* Desktop sidebar (hidden on phones — phones get the bottom nav). */}
            <aside className="hidden w-60 shrink-0 border-r border-zinc-200 p-5 md:block dark:border-zinc-800">
              <Link href="/" className="text-xl font-bold tracking-tight">
                Mumble <span className="text-indigo-600 dark:text-indigo-400">2.0</span>
              </Link>
              <nav aria-label="Primary" className="mt-6">
                <ul className="flex flex-col gap-1">
                  {SIDEBAR_LINKS.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="block min-h-11 rounded-lg px-3 py-2.5 text-[15px] font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              <p className="mt-8 text-xs leading-5 text-zinc-500">
                Real-time chat on Supabase Auth, Realtime, and Row Level Security.
              </p>
            </aside>
            {/* Phone layout: content padded for the fixed bottom nav. */}
            <main className="min-w-0 flex-1 pb-20 md:pb-0">{children}</main>
          </div>
          <BottomNav />
        </AuthProvider>
      </body>
    </html>
  );
}
