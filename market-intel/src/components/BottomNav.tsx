"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe2, List, Settings } from "lucide-react";

/**
 * The portfolio, earnings and weekly-review screens are not in the bar (1.10.0): they still exist, so the
 * "דוח מחר" and Friday review notifications, which open them, keep working.
 */
const TABS = [
  { href: "/", label: "רשימה", icon: List },
  { href: "/world", label: "עולם", icon: Globe2 },
  { href: "/settings", label: "הגדרות", icon: Settings },
] as const;

/** Fixed bottom tab bar (thumb-reachable on iPhone; respects the home-indicator safe area). */
export function BottomNav() {
  const pathname = usePathname();
  const active = (href: string) => (href === "/" ? pathname === "/" || pathname.startsWith("/asset") || pathname.startsWith("/coins") : pathname.startsWith(href));
  return (
    <nav aria-label="ניווט ראשי" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-xl grid-cols-3">
        {TABS.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={active(href) ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${active(href) ? "text-accent" : "text-muted"}`}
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
