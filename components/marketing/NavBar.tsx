"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { EvoBrandLogo } from "@/components/ui/EvoBrandLogo";

const PRIMARY = [
  { href: "/#member-advantages", label: "How it works" },
  { href: "/network", label: "Network" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/membership", label: "Membership" },
];
const MORE = [
  { href: "/events-calendar", label: "Events" },
  { href: "/resources", label: "Resource library" },
  { href: "/about", label: "About EVOALLIANCE" },
  { href: "/ecosystem", label: "EVOBRAND ONE" },
  { href: "/ecosystem#bolt", label: "Meet Bolt" },
  { href: "/contact", label: "Contact" },
];

export function NavBar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <header onClick={(event) => {
      if ((event.target as Element).closest("a")) {
        setExpanded(false);
        setMobileOpen(false);
      }
    }} className="sticky top-0 z-40 border-b border-white/10 bg-[#031120]/92 backdrop-blur-lg">
      <div className="mx-auto flex h-20 max-w-[1360px] items-center justify-between gap-4 px-5 lg:px-8">
        <EvoBrandLogo size="sm" href="/" />

        <nav
          aria-label="Primary Navigation"
          className="hidden items-center gap-6 xl:flex"
        >
          {PRIMARY.map((l) => {
            const active =
              pathname === l.href ||
              (l.href !== "/" && pathname.startsWith(`${l.href}/`));
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap text-sm font-semibold tracking-normal transition-colors ${
                  active
                    ? "text-[#22C8E5]"
                    : "text-slate-200 hover:text-white"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
          <div className="relative"
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
            }}
            onKeyDown={event => {
              if (event.key === "Escape") {
                setExpanded(false);
                trigger.current?.focus();
              }
            }}>
            <button ref={trigger} type="button" aria-expanded={expanded} aria-controls="resource-links"
              onClick={() => setExpanded(!expanded)}
              className="flex min-h-11 items-center gap-2 text-sm font-semibold hover:text-cyan">
              Resources <span aria-hidden="true">⌄</span>
            </button>
            <div hidden={!expanded} id="resource-links" className="absolute right-0 top-full w-60 rounded-panel border border-card-border bg-surface p-2 shadow-xl">
              {MORE.map(item => (
                <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}
                  className="block rounded-control px-4 py-3 text-sm hover:bg-white/10">{item.label}</Link>
              ))}
            </div>
          </div>
        </nav>

        <div className="hidden items-center gap-3 sm:flex">
          <Link
            href="/login"
            className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-slate-200 transition-colors hover:text-white"
          >
            Member Login
          </Link>
          <ButtonLink href="/join" size="md" className="whitespace-nowrap">
            Join the Alliance
          </ButtonLink>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
          onKeyDown={(event) => { if (event.key === "Escape") setMobileOpen(false); }}
          aria-label="Toggle navigation menu"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 text-white xl:hidden"
        >
          {mobileOpen ? "✕" : "☰"}
        </button>
      </div>

      {mobileOpen && (
        <div id="mobile-navigation" className="max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-white/10 bg-[#031120] px-6 py-5 xl:hidden" onKeyDown={(event) => { if (event.key === "Escape") { setMobileOpen(false); document.querySelector<HTMLButtonElement>('[aria-controls="mobile-navigation"]')?.focus(); } }}>
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {[{ href: "/", label: "Home" }, ...PRIMARY, ...MORE].map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setMobileOpen(false)}
                aria-current={pathname === l.href ? "page" : undefined}
                className="py-2 text-base font-semibold text-slate-200 hover:text-[#22C8E5]"
              >
                {l.label}
              </Link>
            ))}
            <div className="mt-3 flex flex-col gap-2.5 border-t border-white/10 pt-4" onClick={() => setMobileOpen(false)}>
              <ButtonLink href="/login" variant="outline" size="md">
                Member Login
              </ButtonLink>
              <ButtonLink href="/join" size="md">
                Join the Alliance
              </ButtonLink>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
