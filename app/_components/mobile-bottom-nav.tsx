"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

// Phone-only bottom bar for teachers: the four things done standing in a
// classroom. Scan opens the scanner for the class on screen, or the last
// class opened (the same memory the class menu uses), else the Today page.
// Everything else stays in the top menu.
const LAST_CLASS_KEY = "rollcall:last-class-id";

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
}
const getLast = () => localStorage.getItem(LAST_CLASS_KEY);
const getServerLast = () => null;

const ICONS = {
  today: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  scan: "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16",
  classes: "M4 4h16v16H4zM4 9h16",
  messages: "M4 5h16v11H8l-4 4z",
};

export default function MobileBottomNav({ firstClassSlug }: { firstClassSlug: string | null }) {
  const pathname = usePathname();
  const params = useParams<{ classSlug?: string }>();
  const last = useSyncExternalStore(subscribe, getLast, getServerLast);
  const slug = params?.classSlug ?? last ?? firstClassSlug;

  const items = [
    { key: "today", label: "Today", href: "/dashboard", active: pathname === "/dashboard" },
    { key: "scan", label: "Scan", href: slug ? `/scan/${slug}` : "/dashboard", active: pathname.startsWith("/scan/") },
    {
      key: "classes",
      label: "Classes",
      href: slug ? `/dashboard/classes/${slug}` : "/dashboard",
      active: pathname.startsWith("/dashboard/classes/"),
    },
    { key: "messages", label: "Messages", href: "/messages", active: pathname === "/messages" },
  ] as const;

  return (
    <nav
      aria-label="Quick menu"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          aria-current={it.active ? "page" : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${
            it.active ? "font-semibold text-navy" : "text-muted"
          }`}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={it.active ? 2 : 1.7} aria-hidden="true">
            <path d={ICONS[it.key]} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
