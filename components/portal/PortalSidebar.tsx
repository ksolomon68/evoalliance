"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { logout } from "@/app/actions/auth";
import { switchActiveBusiness } from "@/app/actions/active-business";
import { Button } from "@/components/ui/Button";
import { EvoBrandLogo } from "@/components/ui/EvoBrandLogo";

type HubNavSection = {
  label: string;
  items: { href: string; label: string }[];
};

const HUB_SECTIONS: HubNavSection[] = [
  {
    label: "Workspace",
    items: [
      { href: "/portal", label: "Intelligence Hub" },
      { href: "/portal/features", label: "All Features" },
    ],
  },
  {
    label: "Network",
    items: [
      { href: "/portal/profile", label: "Business Profile" },
      { href: "/portal/profile/capabilities", label: "Capabilities & Evidence" },
      { href: "/portal/connections", label: "Connections & matches" },
      { href: "/portal/referrals", label: "Strategic Referrals" },
      { href: "/portal/messages", label: "Messages" },
    ],
  },
  {
    label: "Opportunities",
    items: [
      { href: "/portal/opportunities", label: "Opportunity Center" },
      { href: "/portal/teams", label: "Build a Team" },
      { href: "/portal/marketplace", label: "Deals & Jobs" },
    ],
  },
  {
    label: "Growth & intelligence",
    items: [
      { href: "/portal/growth", label: "Growth Plan" },
      { href: "/portal/impact", label: "Impact Report" },
      { href: "/portal/analytics", label: "Profile Analytics" },
      { href: "/portal/ai-sandbox", label: "AI Executive Sandbox" },
      { href: "/portal/bolt", label: "Bolt Concierge" },
      { href: "/portal/readiness", label: "Readiness & Privacy" },
    ],
  },
  {
    label: "Community",
    items: [
      { href: "/portal/events", label: "Alliance Events" },
      { href: "/portal/milestones", label: "Ribbon Cuttings" },
      { href: "/portal/stories", label: "Community Stories" },
    ],
  },
  {
    label: "Membership & councils",
    items: [
      { href: "/portal/dues", label: "Membership & Billing" },
      { href: "/portal/documents", label: "Document Vault" },
      { href: "/portal/board", label: "Leadership Council" },
      { href: "/portal/committees", label: "Committees" },
      { href: "/portal/meetings", label: "Meetings & Agendas" },
      { href: "/portal/voting", label: "Council Voting" },
      { href: "/portal/advocacy", label: "Policy Watch" },
    ],
  },
];

const tools = HUB_SECTIONS.flatMap(section => section.items);
const temporaryPins = new Map<string, string>();

function subscribePins(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener("portal-pins", refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener("portal-pins", refresh);
  };
}

function readPins(key: string) {
  const fallback = temporaryPins.get(key);
  if (fallback !== undefined) return fallback;
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

// Only store known tool paths. Separate preferences by active business.
function usePinnedTools(memberId?: string) {
  const key = "evo:tools:" + memberId;
  const snapshot = useSyncExternalStore(subscribePins, () => readPins(key), () => "");
  const saved = new Set(snapshot.split("|"));
  const pins = tools.filter(item => saved.has(item.href));

  function togglePin(href: string) {
    const paths = new Set(pins.map(item => item.href));
    if (paths.has(href)) paths.delete(href);
    else paths.add(href);
    const value = [...paths].join("|");
    try {
      localStorage.setItem(key, value);
      temporaryPins.delete(key);
    } catch {
      temporaryPins.set(key, value);
    }
    window.dispatchEvent(new Event("portal-pins"));
  }
  return { pins, togglePin };
}

function SidebarContent({
  memberId,
  pathname,
  isLocked,
  onNavigate,
}: {
  memberId?: string;
  pathname: string;
  isLocked: boolean;
  onNavigate?: () => void;
}) {
  const { pins, togglePin } = usePinnedTools(memberId);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const results = HUB_SECTIONS.map(section => ({
    ...section,
    items: section.items.filter(item =>
      (section.label + " " + item.label + " " + item.href.slice("/portal/".length) + (item.href === "/portal/connections" ? " matchmaking" : "")).toLowerCase().includes(term)
    ),
  })).filter(section => section.items.length);
  const current = tools
    .filter(item => pathname === item.href || pathname.startsWith(item.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0];

  return (
    <div className="flex h-full min-h-0 w-full flex-col" onClick={event => {
      if ((event.target as Element).closest("a")) onNavigate?.();
    }}>
      <div className="flex flex-col gap-2 border-b border-card-border pl-4 pr-12 py-4">
        <EvoBrandLogo size="sm" href={isLocked ? "/portal/dues" : "/portal"} />
        {isLocked && (
          <div className="px-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 text-label font-semibold uppercase tracking-wider text-amber-300">
              <span aria-hidden="true">🔒</span> Payment Required
            </div>
          </div>
        )}
      </div>

      {isLocked ? (
        <Link href="/portal/dues" className="mx-4 mt-4 rounded-control bg-cyan p-3 text-center text-sm font-semibold text-obsidian">Review membership payment</Link>
      ) : (
        <div className="px-4 pt-4">
          <input type="search" aria-label="Find a member tool" placeholder="Find a tool…"
            className="evo-field" value={query} onChange={event => setQuery(event.target.value)} />
          <p role="status" className={results.length ? "sr-only" : "mt-3 text-sm text-slate-300"}>
            {term && (results.length ? results.reduce((n, section) => n + section.items.length, 0) + " tools found" : "No tools found. Try another name.")}
          </p>
        </div>
      )}
      <nav
        aria-label="Business Intelligence Hub Navigation"
        className="min-h-0 flex-1 overflow-y-auto py-4"
      >
        {!term && !isLocked && pins.length > 0 && (
          <div className="mx-3 border-b border-card-border pb-2">
            <p className="px-2 py-1 text-label font-semibold text-cyan-bright">Pinned tools</p>
            {pins.map(item => (
              <div key={item.href} className="flex items-center">
                <Link href={item.href} className="flex min-h-11 flex-1 items-center rounded-control px-2 text-sm hover:bg-white/10">{item.label}</Link>
                <button type="button" className="size-11 shrink-0 text-cyan-bright" aria-label={"Unpin " + item.label}
                  onClick={() => togglePin(item.href)}>★</button>
              </div>
            ))}
          </div>
        )}
        {results.map(section => {
          const selected = section.items.some(item => item.href === current?.href);
          return (
            <details key={section.label + (term ? "-search" : "")} className="group mx-3 border-b border-card-border py-1"
              open={Boolean(term) || selected || (!isLocked && ["Workspace", "Network"].includes(section.label))}>
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-1 px-2 text-label font-semibold text-slate-300 hover:text-white">
                {section.label}
                <span aria-hidden="true" className="group-open:rotate-180">⌄</span>
              </summary>
              {section.items.map(item => {
                if (isLocked && item.href !== "/portal/dues") {
                  return <span key={item.href} aria-disabled="true" className="block px-3 py-2 text-sm text-slate-400">{item.label} · Locked</span>;
                }
                return (
                  <div key={item.href} className="flex items-center">
                    <Link href={item.href}
                      aria-current={item.href === current?.href ? "page" : undefined}
                      className="flex min-h-11 min-w-0 flex-1 items-center rounded-control border-l-2 border-transparent px-2 text-sm text-slate-200 hover:bg-white/10 aria-[current=page]:border-cyan aria-[current=page]:bg-cyan/15 aria-[current=page]:font-semibold aria-[current=page]:text-white">
                      {item.label}
                    </Link>
                    {!isLocked && memberId && (
                      <button type="button" aria-label={"Pin " + item.label} aria-pressed={pins.includes(item)}
                        className="size-11 shrink-0 rounded-control text-slate-400 hover:bg-white/10 hover:text-white aria-pressed:text-cyan-bright"
                        onClick={() => togglePin(item.href)}>
                        <span aria-hidden="true">{pins.includes(item) ? "★" : "☆"}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </details>
          );
        })}
      </nav>

      <div className="border-t border-card-border px-4 py-3 text-label text-slate-400">
        <div className="font-semibold text-white">EVOBRAND ONE | CONNECT</div>
        <div>Where Connections Become Opportunities.</div>
      </div>
    </div>
  );
}

export function PortalShell({
  orgName,
  businessName,
  memberStatus = "active",
  isOrgAdmin = false,
  activeMemberId,
  linkedBusinesses = [],
  children,
}: {
  orgName: string;
  businessName: string;
  memberStatus?: string;
  isOrgAdmin?: boolean;
  activeMemberId?: string;
  linkedBusinesses?: { memberId: string; businessName: string }[];
  children: React.ReactNode;
}) {
  void orgName;
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    const closeDrawer = () => { if (desktop.matches) drawer.current?.close(); };
    desktop.addEventListener("change", closeDrawer);
    return () => desktop.removeEventListener("change", closeDrawer);
  }, []);
  const isLocked = memberStatus !== "active";

  return (
    <div className="flex min-h-screen bg-obsidian text-white">
      <a href="#portal-content" className="fixed left-3 top-3 z-50 -translate-y-[160%] rounded-control bg-cyan p-3 font-semibold text-obsidian focus:translate-y-0">Skip to content</a>
      {/* Desktop Left Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 border-r border-card-border bg-[#003258]/45 md:flex md:flex-col">
        <SidebarContent
          memberId={activeMemberId}
          key={pathname}
          pathname={pathname}
          isLocked={isLocked}
        />
      </aside>

      {/* Mobile Drawer Sidebar */}
      <dialog ref={drawer} id="portal-menu" aria-label="Member navigation"
        className="portal-drawer fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh w-72 max-w-[90vw] bg-obsidian text-white backdrop:bg-black/70"
        onClick={event => {
          if (event.target === event.currentTarget) drawer.current?.close();
        }}>
        <button type="button" aria-label="Close navigation menu" onClick={() => drawer.current?.close()}
          className="absolute right-1 top-2 grid size-11 place-items-center rounded-control hover:bg-white/10">✕</button>
        <SidebarContent memberId={activeMemberId} key={pathname} pathname={pathname} isLocked={isLocked} onNavigate={() => drawer.current?.close()} />
      </dialog>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 flex-wrap py-2 items-center justify-between gap-2 border-b border-card-border bg-[#003258]/60 px-3 backdrop-blur-md sm:px-5">
          <div className="flex min-w-0 max-w-full items-center gap-3">
            <button
              type="button"
              aria-haspopup="dialog" aria-controls="portal-menu"
              onClick={() => drawer.current?.showModal()}
              aria-label="Open menu"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-white/15 text-white md:hidden"
            >
              ☰
            </button>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
                Business Intelligence Hub
              </div>
              {linkedBusinesses.length > 1 ? (
                <form action={switchActiveBusiness} className="flex min-w-0 items-center gap-1.5">
                  <label htmlFor="active-business" className="sr-only">
                    Acting for business
                  </label>
                  <select
                    id="active-business"
                    name="memberId"
                    defaultValue={activeMemberId}
                    className="min-w-0 max-w-[12rem] flex-1 truncate rounded-md border border-white/20 bg-[#031120] px-2 py-1 text-sm font-semibold text-white focus:border-[#22C8E5] focus:outline-none focus:ring-2 focus:ring-[#22C8E5]/50"
                  >
                    {linkedBusinesses.map((b) => (
                      <option key={b.memberId} value={b.memberId}>
                        {b.businessName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="shrink-0 rounded-md border border-white/20 px-2 py-1 text-label font-semibold text-white hover:border-[#22C8E5] focus:outline-none focus:ring-2 focus:ring-[#22C8E5]/50"
                  >
                    Switch
                  </button>
                </form>
              ) : (
                <div className="truncate text-sm font-semibold text-white">
                  {businessName}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {!isLocked && (
              <Link
                href="/portal/teams/new"
                aria-label="Build a Team"
                className="shrink-0 whitespace-nowrap rounded-lg bg-[#22C8E5] px-3 py-1.5 text-xs font-bold text-[#031120] hover:bg-[#56DAF0] focus:outline-none focus:ring-2 focus:ring-white"
              >
                + <span className="hidden sm:inline">Build a </span>Team
              </Link>
            )}
            {isOrgAdmin && (
              <Link
                href="/dashboard"
                className="rounded-lg border border-[#22C8E5]/40 bg-[#22C8E5]/15 px-3 py-1.5 text-xs font-semibold text-[#56DAF0] transition-colors hover:bg-[#22C8E5]/25 hover:text-white"
              >
                Admin Console →
              </Link>
            )}
            <Link
              href="/network"
              className="hidden text-xs font-medium text-[#22C8E5] hover:underline sm:inline"
            >
              Public Network ↗
            </Link>
            <form action={logout}>
              <Button type="submit" variant="outline" size="sm">
                Sign Out
              </Button>
            </form>
          </div>
        </header>

        <main id="portal-content" tabIndex={-1} className="flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-24">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
