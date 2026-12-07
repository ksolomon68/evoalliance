"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export type EngagementRow = {
  event_kind: string;
  event_day: string;
};

export function PersonalAnalyticsClient({
  businessName,
  events,
  connectionsCount,
}: {
  businessName: string;
  events: EngagementRow[];
  connectionsCount: number;
}) {
  const [days, setDays] = useState<7 | 30 | 90>(30);

  const cutoff = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const filtered = events.filter((e) => e.event_day >= cutoff);

  const views = filtered.filter((e) => e.event_kind === "profile_view").length;
  const websiteClicks = filtered.filter((e) => e.event_kind === "website_click").length;
  const videoOpens = filtered.filter((e) => e.event_kind === "video_open").length;

  function exportCsv() {
    const rows = [
      ["Metric", `Last ${days} Days`],
      ["Business", businessName],
      ["Anonymized Profile Visits", String(views)],
      ["Website Clicks", String(websiteClicks)],
      ["Video Opens", String(videoOpens)],
      ["Total Connection Requests Received", String(connectionsCount)],
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `evoalliance-analytics-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {([7, 30, 90] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                days === d
                  ? "bg-[#22C8E5] text-[#031120]"
                  : "border border-white/15 bg-obsidian text-slate-300 hover:text-white"
              }`}
            >
              Last {d} Days
            </button>
          ))}
        </div>
        <Button type="button" size="sm" variant="outline" onClick={exportCsv}>
          Export CSV Summary
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="!p-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Profile Visits ({days}d)
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-[#22C8E5]">
            {views}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Deduplicated daily · anonymized</div>
        </Card>
        <Card className="!p-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Website Clicks ({days}d)
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-white">
            {websiteClicks}
          </div>
        </Card>
        <Card className="!p-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Video Opens ({days}d)
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-white">
            {videoOpens}
          </div>
        </Card>
        <Card className="!p-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Connection Requests
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-emerald-300">
            {connectionsCount}
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-white">
            Privacy-Preserving Telemetry Notice
          </h2>
          <Badge tone="cyan">Verified Counts Only</Badge>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          Personal Profile Analytics tracks aggregate, daily-deduplicated profile visibility without disclosing individual visitor identities. Own-account and staff views are excluded.
        </p>
      </Card>
    </div>
  );
}
