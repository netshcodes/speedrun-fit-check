"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/ThemeToggle";

const NAV_ITEMS = [
  { href: "/audit", label: "Audit" },
  { href: "/demo", label: "Demo" },
  { href: "/about", label: "Why this exists" },
] as const;

const LINK_BASE_CLASSES =
  "whitespace-nowrap rounded-md px-2 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base sm:px-2.5";

export function SiteNav() {
  const pathname = usePathname();
  const isHome = pathname === "/";

  return (
    <header className="border-b border-border-base bg-bg-base">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <Link
            href="/"
            aria-current={isHome ? "page" : undefined}
            className="min-w-0 truncate rounded-sm text-sm font-semibold text-fg-base transition-colors hover:text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base"
          >
            Speedrun Fit Check
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`${LINK_BASE_CLASSES} ${
                    active
                      ? "bg-bg-subtle text-fg-base"
                      : "text-fg-muted hover:text-fg-base"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <ThemeToggle />
      </div>
    </header>
  );
}

export default SiteNav;
