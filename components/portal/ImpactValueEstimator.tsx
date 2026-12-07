"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export function ImpactValueEstimator({
  verifiedCounts,
}: {
  verifiedCounts: {
    events: number;
    connections: number;
    referrals: number;
    opportunitiesSaved: number;
    storiesPublished: number;
  };
}) {
  const [avgDealValue, setAvgDealValue] = useState(5000);
  const [expectedDeals, setExpectedDeals] = useState(2);
  const [hoursSavedPerMonth, setHoursSavedPerMonth] = useState(4);
  const [hourlyRate, setHourlyRate] = useState(125);

  const estimatedPipelineValue = avgDealValue * expectedDeals;
  const estimatedTimeSavingsAnnual = hoursSavedPerMonth * 12 * hourlyRate;
  const totalEstimatedImpact = estimatedPipelineValue + estimatedTimeSavingsAnnual;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Events Registered (Verified)", val: verifiedCounts.events },
          { label: "Active Connections (Verified)", val: verifiedCounts.connections },
          { label: "Referrals Exchanged (Verified)", val: verifiedCounts.referrals },
          { label: "Saved Opportunities (Verified)", val: verifiedCounts.opportunitiesSaved },
          { label: "Published Stories (Verified)", val: verifiedCounts.storiesPublished },
        ].map((stat) => (
          <Card key={stat.label} className="!p-4">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {stat.label}
            </div>
            <div className="mt-2 font-display text-2xl font-bold text-[#22C8E5]">
              {stat.val}
            </div>
          </Card>
        ))}
      </div>

      <Card className="border-[#22C8E5]/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Badge tone="amber">Self-Reported Planning Estimate (Not Guaranteed Revenue)</Badge>
            <h2 className="mt-2 font-display text-xl font-bold text-white">
              Interactive Membership Value Estimator
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Adjust your own business assumptions to estimate potential annual value from strategic referrals, teaming introductions, and AI/readiness time savings.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-7">
            <label className="text-xs text-slate-200">
              <div className="flex justify-between">
                <span>Average Client / Contract Value ($)</span>
                <strong className="font-mono text-[#22C8E5]">
                  ${avgDealValue.toLocaleString()}
                </strong>
              </div>
              <input
                type="range"
                min={500}
                max={50000}
                step={500}
                value={avgDealValue}
                onChange={(e) => setAvgDealValue(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#22C8E5]"
              />
            </label>

            <label className="text-xs text-slate-200">
              <div className="flex justify-between">
                <span>Target Closed Referrals / Partnerships per Year</span>
                <strong className="font-mono text-[#22C8E5]">{expectedDeals}</strong>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={expectedDeals}
                onChange={(e) => setExpectedDeals(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#22C8E5]"
              />
            </label>

            <label className="text-xs text-slate-200">
              <div className="flex justify-between">
                <span>Estimated Research / Admin Hours Saved per Month</span>
                <strong className="font-mono text-[#22C8E5]">
                  {hoursSavedPerMonth} hrs/mo
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={1}
                value={hoursSavedPerMonth}
                onChange={(e) => setHoursSavedPerMonth(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#22C8E5]"
              />
            </label>

            <label className="text-xs text-slate-200">
              <div className="flex justify-between">
                <span>Executive / Team Hourly Value ($)</span>
                <strong className="font-mono text-[#22C8E5]">${hourlyRate}/hr</strong>
              </div>
              <input
                type="range"
                min={50}
                max={350}
                step={25}
                value={hourlyRate}
                onChange={(e) => setHourlyRate(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#22C8E5]"
              />
            </label>
          </div>

          <div className="flex flex-col justify-center rounded-2xl border border-[#22C8E5]/30 bg-obsidian p-6 lg:col-span-5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Self-Reported Annual Estimate
            </div>
            <div className="mt-2 font-display text-4xl font-extrabold text-[#22C8E5]">
              ${totalEstimatedImpact.toLocaleString()}
            </div>
            <div className="mt-4 flex flex-col gap-1.5 text-xs text-slate-300">
              <div className="flex justify-between">
                <span>Pipeline / Referral Estimate:</span>
                <span className="font-mono text-white">
                  ${estimatedPipelineValue.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Annual Time-Savings Estimate:</span>
                <span className="font-mono text-white">
                  ${estimatedTimeSavingsAnnual.toLocaleString()}
                </span>
              </div>
            </div>
            <p className="mt-4 text-[11px] text-slate-400">
              Illustrative estimate based solely on your sliders above — not verified revenue or a guarantee of commercial returns.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
