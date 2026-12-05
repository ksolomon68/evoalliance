"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_SECTIONS } from "./nav-config";
import { EvoBrandLogo } from "@/components/ui/EvoBrandLogo";

export function Sidebar({
  orgName,
  marketRegion = "Dallas-Fort Worth, TX",
  advocacyEnabled = true,
}: {
  orgName: string;
  marketRegion?: string;
  advocacyEnabled?: boolean;
}) {
  const pathname = usePathname();

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-card-border bg-[#003258]/45 md:flex">
      <div className="flex flex-col gap-2 border-b border-card-border px-4 py-4">
        <EvoBrandLogo size="sm" href="/dashboard" />
        <div className="flex items-center justify-between px-1">
          <span className="truncate text-xs font-semibold text-white">
            {orgName}
          </span>
          <span className="truncate text-[10px] font-medium text-[#22C8E5]">
            {marketRegion}
          </span>
        </div>
      </div>

      <nav aria-label="Alliance Administration" className="flex-1 overflow-y-auto py-4">
        {NAV_SECTIONS.map((section) => {
          const visibleItems = section.items.filter(
            (item) => !item.requiresAdvocacy || advocacyEnabled
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={section.label} className="mb-5 px-3">
              <div className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {section.label}
              </div>
              <div className="flex flex-col gap-0.5">
                {visibleItems.map((item) => {
                  const active =
                    pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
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
          );
        })}
      </nav>

      <div className="border-t border-card-border px-4 py-3 text-[11px] text-slate-400">
        <div className="font-semibold text-white">EVOBRAND ONE | CONNECT</div>
        <div>Strategic Relationships. Shared Success.</div>
      </div>
    </aside>
  );
}
