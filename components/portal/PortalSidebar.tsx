"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logout } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { EvoBrandLogo } from "@/components/ui/EvoBrandLogo";

type HubNavSection = {
  label: string;
  items: { href: string; label: string; icon: string }[];
};

const HUB_SECTIONS: HubNavSection[] = [
  {
    label: "Command Center",
    items: [
      { href: "/portal", label: "Intelligence Hub", icon: "◈" },
      { href: "/portal/features", label: "All Features", icon: "⊞" },
    ],
  },
  {
    label: "Business Network",
    items: [
      { href: "/portal/profile", label: "Business Profile", icon: "🏢" },
      { href: "/portal/connections", label: "Matchmaking", icon: "🤝" },
      { href: "/portal/referrals", label: "Strategic Referrals", icon: "↗" },
      { href: "/portal/messages", label: "Messages", icon: "✉️" },
    ],
  },
  {
    label: "Opportunities & Impact",
    items: [
      { href: "/portal/opportunities", label: "Opportunity Center", icon: "🎯" },
      { href: "/portal/marketplace", label: "Deals & Jobs", icon: "💼" },
      { href: "/portal/impact", label: "Membership Impact", icon: "📊" },
      { href: "/portal/analytics", label: "Profile Analytics", icon: "📈" },
    ],
  },
  {
    label: "AI & EVOBRAND ONE",
    items: [
      { href: "/portal/ai-sandbox", label: "AI Executive Sandbox", icon: "🧪" },
      { href: "/portal/bolt", label: "Bolt Concierge", icon: "⚡" },
      { href: "/portal/readiness", label: "Readiness & Privacy", icon: "🧭" },
    ],
  },
  {
    label: "Events & Community",
    items: [
      { href: "/portal/events", label: "Alliance Events", icon: "🗓️" },
      { href: "/portal/milestones", label: "Ribbon Cuttings", icon: "🎀" },
      { href: "/portal/stories", label: "Community Stories", icon: "📰" },
    ],
  },
  {
    label: "Membership & Councils",
    items: [
      { href: "/portal/dues", label: "Membership & Billing", icon: "💳" },
      { href: "/portal/documents", label: "Document Vault", icon: "📁" },
      { href: "/portal/board", label: "Leadership Council", icon: "🏛️" },
      { href: "/portal/committees", label: "Committees", icon: "👥" },
      { href: "/portal/meetings", label: "Meetings & Agendas", icon: "📋" },
      { href: "/portal/voting", label: "Council Voting", icon: "🗳️" },
      { href: "/portal/advocacy", label: "Policy Watch", icon: "⚖️" },
    ],
  },
];

function SidebarContent({
  orgName,
  businessName,
  pathname,
  isLocked,
  onNavigate,
}: {
  orgName: string;
  businessName: string;
  pathname: string;
  isLocked: boolean;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-col gap-2 border-b border-card-border px-4 py-4">
        <EvoBrandLogo size="sm" href={isLocked ? "/portal/dues" : "/portal"} />
        <div className="px-1">
          <div className="truncate text-[10px] font-bold uppercase tracking-wider text-[#22C8E5]">
            {orgName} · Business Hub
          </div>
          <div className="truncate text-xs font-semibold text-white">
            {businessName}
          </div>
          {isLocked && (
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              <span aria-hidden="true">🔒</span> Payment Required
            </div>
          )}
        </div>
      </div>

      <nav
        aria-label="Business Intelligence Hub Navigation"
        className="flex-1 overflow-y-auto py-4"
      >
        {HUB_SECTIONS.map((section) => (
          <div key={section.label} className="mb-5 px-3">
            <div className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {section.label}
            </div>
            <div className="flex flex-col gap-0.5">
              {section.items.map((item) => {
                const isBillingLink = item.href === "/portal/dues";
                const locked = isLocked && !isBillingLink;
                const active =
                  pathname === item.href ||
                  (item.href !== "/portal" &&
                    pathname.startsWith(`${item.href}/`));
                if (locked) {
                  return (
                    <span
                      key={item.href}
                      aria-disabled="true"
                      title="Complete membership payment to unlock"
                      className="flex cursor-not-allowed items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-500/80 select-none"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="text-xs opacity-50" aria-hidden="true">
                          {item.icon}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="text-[10px] opacity-60" aria-hidden="true">
                        🔒
                      </span>
                    </span>
                  );
                }
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "border border-[#22C8E5]/30 bg-[#22C8E5]/15 text-white"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <span className="text-xs text-[#22C8E5]" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-card-border px-4 py-3 text-[11px] text-slate-400">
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
  children,
}: {
  orgName: string;
  businessName: string;
  memberStatus?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isLocked = memberStatus !== "active";

  return (
    <div className="flex min-h-screen bg-obsidian text-white">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-card-border bg-[#003258]/45 md:flex md:flex-col">
        <SidebarContent
          orgName={orgName}
          businessName={businessName}
          pathname={pathname}
          isLocked={isLocked}
        />
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-card-border bg-[#031120]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              ✕
            </button>
            <SidebarContent
              orgName={orgName}
              businessName={businessName}
              pathname={pathname}
              isLocked={isLocked}
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-card-border bg-[#003258]/60 px-5 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white md:hidden"
            >
              ☰
            </button>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
                Business Intelligence Hub
              </div>
              <div className="truncate text-sm font-semibold text-white">
                {businessName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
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

        <main className="flex-1 p-6 md:p-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
