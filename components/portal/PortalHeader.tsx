"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { EvoBrandLogo } from "@/components/ui/EvoBrandLogo";

const HUB_LINKS = [
  { href: "/portal", label: "Intelligence Hub" },
  { href: "/portal/features", label: "All Features" },
  { href: "/portal/profile", label: "Business Profile" },
  { href: "/portal/connections", label: "Matchmaking" },
  { href: "/portal/opportunities", label: "Opportunities" },
  { href: "/portal/referrals", label: "Referrals" },
  { href: "/portal/messages", label: "Messages" },
  { href: "/portal/events", label: "Events" },
  { href: "/portal/ai-sandbox", label: "AI Sandbox" },
  { href: "/portal/stories", label: "Stories" },
  { href: "/portal/milestones", label: "Ribbon Cuttings" },
  { href: "/portal/impact", label: "Impact" },
  { href: "/portal/analytics", label: "Analytics" },
  { href: "/portal/readiness", label: "Readiness" },
  { href: "/portal/bolt", label: "Bolt Concierge" },
  { href: "/portal/dues", label: "Membership" },
];

export function PortalHeader({
  orgName,
  businessName,
}: {
  orgName: string;
  businessName: string;
}) {
  const pathname = usePathname();

  return (
    <header className="border-b border-card-border bg-[#003258]/75 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
        <div className="flex items-center gap-3.5">
          <EvoBrandLogo size="sm" href="/portal" />
          <div className="hidden h-6 w-px bg-white/15 sm:block" />
          <div className="min-w-0">
            <div className="truncate text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
              {orgName} · Business Intelligence Hub
            </div>
            <div className="truncate text-sm font-semibold text-white">
              {businessName}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/network"
            className="hidden text-xs font-medium text-slate-300 hover:text-white md:inline"
          >
            Public Network
          </Link>
          <form action={logout}>
            <Button type="submit" variant="outline" size="sm">
              Sign Out
            </Button>
          </form>
        </div>
      </div>

      <nav
        aria-label="Business Intelligence Hub Navigation"
        className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-6 pb-2.5 text-xs"
      >
        {HUB_LINKS.map((link) => {
          const active =
            pathname === link.href ||
            (link.href !== "/portal" && pathname.startsWith(`${link.href}/`));
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`shrink-0 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                active
                  ? "bg-[#22C8E5] text-[#031120]"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
