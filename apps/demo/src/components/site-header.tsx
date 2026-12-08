"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, ShoppingBag, X } from "lucide-react";
import { useCart } from "@/lib/cart";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/forms", label: "Forms" },
  { href: "/tutorial", label: "Tutorial" },
  { href: "/docs", label: "Docs" },
  { href: "/settings", label: "Settings" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { count } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile menu whenever the route changes (including by voice).
  useEffect(() => setMenuOpen(false), [pathname]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
      <a
        href="#content"
        className="sr-only rounded-full bg-ink px-4 py-2 text-paper focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:h-16 sm:gap-6 sm:px-5">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-display text-lg font-bold">
          <span aria-hidden className="grid size-7 place-items-center rounded-full bg-accent text-sm text-accent-ink">
            V
          </span>
          Vox Reactor
        </Link>

        <nav aria-label="Main" className="ml-auto hidden items-center gap-1 text-sm md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`rounded-full px-3 py-1.5 transition-colors ${
                isActive(item.href) ? "bg-ink text-paper" : "text-ink-2 hover:bg-surface hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <Link
          href="/cart"
          aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}
          aria-current={isActive("/cart") ? "page" : undefined}
          className={`relative ml-auto grid size-10 shrink-0 place-items-center rounded-full border border-line transition-colors hover:bg-surface md:ml-2 md:size-9 ${
            isActive("/cart") ? "bg-surface" : ""
          }`}
        >
          <ShoppingBag aria-hidden className="size-4" />
          {count > 0 && (
            <span aria-hidden className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-semibold text-accent-ink">
              {count}
            </span>
          )}
        </Link>

        <button
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          className="grid size-10 shrink-0 place-items-center rounded-full border border-line md:hidden"
        >
          {menuOpen ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
        </button>
      </div>

      {menuOpen && (
        <nav id="mobile-nav" aria-label="Main" className="border-t border-line px-4 pb-4 pt-2 md:hidden">
          <ul className="grid gap-1">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`block rounded-xl px-4 py-3 text-base ${
                    isActive(item.href) ? "bg-ink text-paper" : "hover:bg-surface"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
