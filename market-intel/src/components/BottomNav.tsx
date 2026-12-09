"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, CalendarDays, ClipboardList, List, Settings } from "lucide-react";

const TABS = [
  { href: "/", label: "רשימה", icon: List },
  { href: "/portfolio", label: "התיק שלי", icon: Briefcase },
  { href: "/earnings", label: "דוחות", icon: CalendarDays },
  { href: "/review", label: "סקירה", icon: ClipboardList },
  { href: "/settings", label: "הגדרות", icon: Settings },
] as const;

/** Fixed bottom tab bar (thumb-reachable on iPhone; respects the home-indicator safe area). */
export function BottomNav() {
  const pathname = usePathname();
  const active = (href: string) => (href === "/" ? pathname === "/" || pathname.startsWith("/asset") : pathname.startsWith(href));
  return (
    <nav aria-label="ניווט ראשי" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={active(href) ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${active(href) ? "text-accent" : "text-muted"}`}
            >
              <Icon className="size-5" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
