"use client";

import { useState } from "react";
import { reserveSandboxCohort, cancelSandboxCohort } from "@/app/actions/parity-features";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

type RoleTrack = "owner" | "operations" | "finance" | "marketing";

const LABS: Record<
  RoleTrack,
  {
    label: string;
    focus: string;
    prompt: string;
    sampleOutput: string[];
  }
> = {
  owner: {
    label: "Business Owners & CEOs",
    focus: "Executive strategy, board briefs, and strategic partnership outreach",
    prompt:
      "Draft a concise 90-day strategic partnership brief positioning our DFW firm for prime-subcontractor teaming on municipal infrastructure bids.",
    sampleOutput: [
      "Executive Objective: Establish 3 vetted prime-contractor relationships aligned to core NAICS codes within 90 days.",
      "Capability Proof Points: Highlight bonding capacity, safety record, Texas HUB/small-business certifications, and past municipal delivery.",
      "Governance Guardrail: Never paste confidential client pricing or proprietary bid margins into unapproved public AI tools.",
    ],
  },
  operations: {
    label: "Operations & Delivery",
    focus: "SOP standardization, RFI/submittal checklists, and vendor onboarding",
    prompt:
      "Convert our recurring project kickoff checklist into a standardized 5-gate operational readiness SOP with owner accountability.",
    sampleOutput: [
      "Gate 1 — Contract & Compliance Intake: Verify insurance certificates, W-9, and scope milestones before mobilization.",
      "Gate 2 — Resource & Subcontractor Assignment: Confirm licensed lead, backup coverage, and automated status check-ins.",
      "Automation Candidate (EVOCORE): Auto-route missing compliance documents 14 days before expiration.",
    ],
  },
  finance: {
    label: "Finance & Estimating",
    focus: "Cash-flow forecasting prompts, invoice aging reviews, and bid/no-bid scoring",
    prompt:
      "Build a structured Bid / No-Bid evaluation rubric weighing margin floor, cash-flow terms, bonding exposure, and past performance fit.",
    sampleOutput: [
      "Pass/Fail Thresholds: Net-60+ payment terms require confirmed working-capital line; mandatory NAICS/certification match.",
      "Weighted Scoring: Technical Capability (35%), Margin Viability (30%), Relationship/Teaming Advantage (20%), Delivery Risk (15%).",
      "Executive Control: Keep all financial ratios anonymized when testing prompts outside enterprise environments.",
    ],
  },
  marketing: {
    label: "Marketing & Business Dev",
    focus: "Capability statement copy, executive outreach, and event follow-up sequences",
    prompt:
      "Write a crisp 120-word executive follow-up note after an EVOALLIANCE roundtable proposing a 15-minute capability alignment call.",
    sampleOutput: [
      "Subject: Following up from the EVOALLIANCE Executive Roundtable — [Company Name]",
      "Body: Reference the specific industry priority discussed, state one concrete complementary capability, and propose two 15-minute calendar slots.",
      "Next Step: Log the introduction inside EVOALLIANCE Matchmaking & Strategic Referrals to track outcomes.",
    ],
  },
};

const COHORTS = [
  {
    code: "dfw-exec-ai-101",
    title: "Executive AI Governance & Safe Adoption Lab",
    date: "Monthly DFW Executive Cohort · Virtual & Irving, TX",
    track: "owner" as RoleTrack,
  },
  {
    code: "dfw-ops-automation-201",
    title: "Operations Workflow & Back-Office Automation Workshop",
    date: "Bi-Weekly Practical Lab · Hybrid DFW",
    track: "operations" as RoleTrack,
  },
  {
    code: "dfw-govcon-proposal-301",
    title: "AI-Assisted Procurement & Capability Statement Lab",
    date: "Monthly GovCon Readiness Series · Partnered with EVOGOVCON",
    track: "marketing" as RoleTrack,
  },
];

function downloadIcsReminder(title: string, description: string) {
  const start = new Date(Date.now() + 7 * 86400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T150000Z`;
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//EVOALLIANCE//AI Executive Sandbox//EN",
    "BEGIN:VEVENT",
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:EVOALLIANCE — ${title}`,
    `DESCRIPTION:${description}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

export function AiSandboxInteractive({
  reservedCodes,
}: {
  reservedCodes: string[];
}) {
  const [role, setRole] = useState<RoleTrack>("owner");
  const [showOutput, setShowOutput] = useState(true);
  const activeLab = LABS[role];
  const reservedSet = new Set(reservedCodes);

  return (
    <div className="flex flex-col gap-8">
      {/* Role Practice Labs */}
      <Card className="border-[#22C8E5]/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Badge tone="cyan">Guided Practice Lab Templates</Badge>
            <h2 className="mt-2 font-display text-xl font-bold text-white">
              Role-Based Executive AI Practice Labs
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Predefined executive prompts and structured example outputs for safe team training (not live external LLM generation).
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {(Object.keys(LABS) as RoleTrack[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setRole(key);
                setShowOutput(true);
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                role === key
                  ? "bg-[#22C8E5] text-[#031120]"
                  : "border border-white/15 bg-obsidian text-slate-300 hover:border-[#22C8E5]/50 hover:text-white"
              }`}
            >
              {LABS[key].label}
            </button>
          ))}
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-obsidian p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#22C8E5]">
              Executive Prompt Template · {activeLab.label}
            </div>
            <p className="mt-1 text-xs text-slate-400">{activeLab.focus}</p>
            <div className="mt-3 rounded-lg border border-white/10 bg-[#06213B] p-3.5 font-mono text-xs leading-relaxed text-white">
              “{activeLab.prompt}”
            </div>
            <div className="mt-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowOutput((prev) => !prev)}
              >
                {showOutput ? "Hide Guided Output" : "Run Guided Lab Example"}
              </Button>
            </div>
          </div>

          <div className="rounded-xl border border-[#22C8E5]/25 bg-[#06213B]/90 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#56DAF0]">
              Structured Example Output (Predefined Executive Template)
            </div>
            {showOutput ? (
              <ul className="mt-3 flex flex-col gap-2.5 text-xs leading-relaxed text-slate-200">
                {activeLab.sampleOutput.map((line, i) => (
                  <li
                    key={i}
                    className="rounded-lg border border-white/10 bg-obsidian/70 p-3"
                  >
                    {line}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-slate-400">
                Click &ldquo;Run Guided Lab Example&rdquo; to inspect the structured output and governance checklist.
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Cohort Reservations */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              AI Executive Lab Cohort Reservations
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Reserve your seat in upcoming hands-on EVOBRAND AI &amp; EVOALLIANCE executive workshops and download a calendar reminder.
            </p>
          </div>
          <a
            href="https://evobrandai.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[#22C8E5] hover:underline"
          >
            Full Curriculum at EVOBRAND AI ↗
          </a>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {COHORTS.map((c) => {
            const isReserved = reservedSet.has(c.code);
            return (
              <div
                key={c.code}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-obsidian p-4"
              >
                <div>
                  <Badge tone={isReserved ? "green" : "cyan"}>
                    {isReserved ? "SEAT RESERVED" : "OPEN COHORT"}
                  </Badge>
                  <div className="mt-2 font-display text-sm font-bold text-white">
                    {c.title}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">{c.date}</div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                  {isReserved ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => downloadIcsReminder(c.title, c.date)}
                      >
                        Download .ics
                      </Button>
                      <form action={cancelSandboxCohort.bind(null, c.code)}>
                        <Button type="submit" size="sm" variant="ghost">
                          Cancel
                        </Button>
                      </form>
                    </>
                  ) : (
                    <form action={reserveSandboxCohort}>
                      <input type="hidden" name="cohortCode" value={c.code} />
                      <input type="hidden" name="cohortTitle" value={c.title} />
                      <input type="hidden" name="sessionDate" value={c.date} />
                      <input type="hidden" name="roleTrack" value={c.track} />
                      <Button type="submit" size="sm">
                        Reserve Seat
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
