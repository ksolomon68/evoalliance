"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { evogovconUrl } from "@/lib/ecosystem/evogovcon";

type PillarCard = {
  pillar: "CONNECT" | "COMPETE" | "EVOLVE" | "EXECUTE";
  division: string;
  recommendation: string;
  actionLabel: string;
  actionHref: string;
  external?: boolean;
};

type GuidedScenario = {
  id: string;
  prompt: string;
  summary: string;
  pillars: PillarCard[];
};

const GUIDED_SCENARIOS: GuidedScenario[] = [
  {
    id: "construction-govcon",
    prompt:
      "I own a construction company and want to pursue government contracts while reducing my administrative workload.",
    summary:
      "Cross-ecosystem roadmap generated using EVOALLIANCE's deterministic capability & ecosystem routing rules:",
    pillars: [
      {
        pillar: "CONNECT",
        division: "EVOALLIANCE",
        recommendation:
          "Add NAICS 236/237/238, bonding capacity, and certifications (HUB, SDVOSB, WOSB, MBE) to your Intelligent Business Profile to match with DFW prime contractors, estimators, and subcontracting opportunities.",
        actionLabel: "Open Business Intelligence Hub",
        actionHref: "/portal",
      },
      {
        pillar: "COMPETE",
        division: "EVOGOVCON",
        recommendation:
          "Access government procurement intelligence, solicitation readiness checklists, and teaming partner alignment.",
        actionLabel: "Explore EVOGOVCON",
        actionHref: evogovconUrl("bolt_widget"),
        external: true,
      },
      {
        pillar: "EVOLVE",
        division: "EVOBRAND AI",
        recommendation:
          "Enroll leadership and operations staff in applied AI governance and proposal/estimating workflow readiness programs.",
        actionLabel: "Explore EVOBRAND AI",
        actionHref: "https://evobrandai.com/",
        external: true,
      },
      {
        pillar: "EXECUTE",
        division: "EVOCORE",
        recommendation:
          "Evaluate intelligent automation for bid intake, subcontractor compliance tracking, RFI routing, and back-office invoicing.",
        actionLabel: "View EVOCORE Capabilities",
        actionHref: "https://evobrand.net/evocore/",
        external: true,
      },
    ],
  },
  {
    id: "b2b-partnerships",
    prompt:
      "How do I find complementary strategic partners and qualified referrals in Dallas-Fort Worth?",
    summary:
      "EVOALLIANCE matches members using transparent capability, industry, and objective alignment — never opaque scores:",
    pillars: [
      {
        pillar: "CONNECT",
        division: "EVOALLIANCE Matchmaking",
        recommendation:
          "Complete Core Capabilities, Target Customers, and Partnership Interests in your profile so Strategic Matchmaking surfaces explainable partner introductions and Strategic Referrals.",
        actionLabel: "Browse Business Network",
        actionHref: "/network",
      },
      {
        pillar: "CONNECT",
        division: "Opportunity Center",
        recommendation:
          "Filter active RFPs, RFQs, joint ventures, and commercial subcontracting needs posted by verified Alliance members.",
        actionLabel: "Open Opportunity Center",
        actionHref: "/opportunities",
      },
    ],
  },
  {
    id: "ai-transformation",
    prompt:
      "How can our executive team assess AI readiness and modernize operations safely?",
    summary:
      "Structured readiness pathway across EVOALLIANCE, EVOBRAND AI, and EVOCORE:",
    pillars: [
      {
        pillar: "CONNECT",
        division: "EVOALLIANCE Readiness",
        recommendation:
          "Complete the Business & AI Readiness Assessment inside your Business Intelligence Hub to benchmark governance, data, and workflow maturity.",
        actionLabel: "Take Readiness Assessment",
        actionHref: "/portal/readiness",
      },
      {
        pillar: "EVOLVE",
        division: "EVOBRAND AI",
        recommendation:
          "Build executive AI literacy, governance policy, and practical departmental adoption roadmaps.",
        actionLabel: "Visit EVOBRAND AI",
        actionHref: "https://evobrandai.com/",
        external: true,
      },
      {
        pillar: "EXECUTE",
        division: "EVOCORE",
        recommendation:
          "Scope custom AI agents, CRM/ERP integrations, and process automation tailored to your operational bottlenecks.",
        actionLabel: "Request EVOCORE Brief",
        actionHref: "/contact?topic=evocore",
      },
    ],
  },
];

export function BoltConciergeWidget() {
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  function closePanel() {
    setIsOpen(false);
    trigger.current?.focus();
  }
  const [isOpen, setIsOpen] = useState(false);
  const [activeScenario, setActiveScenario] = useState<GuidedScenario | null>(null);

  useEffect(() => {
    if (isOpen) closeButton.current?.focus();
  }, [isOpen, activeScenario]);

  return (
    <aside onKeyDown={event => {
      if (isOpen && event.key === "Escape") closePanel();
    }} aria-label="Bolt AI Business Concierge" className="font-sans">
      <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
        {isOpen && (
          <div
            id="bolt-concierge-panel"
            role="dialog"
            aria-labelledby="bolt-concierge-title"
            className="flex h-[540px] max-h-[calc(100dvh-110px)] w-[400px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-2xl border border-[#22C8E5]/35 bg-[#031120] shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 bg-[#003258] px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#22C8E5]/40 bg-[#22C8E5]/15 text-sm font-bold text-[#22C8E5]"
                  aria-hidden="true"
                >
                  ⚡
                </span>
                <div>
                  <div
                    id="bolt-concierge-title"
                    className="text-sm font-bold text-white"
                  >
                    Bolt — Business Concierge
                  </div>
                  <div className="text-label text-slate-300">
                    EVOBRAND ONE · Guided Intelligence Mode
                  </div>
                </div>
              </div>
              <button
                type="button"
                ref={closeButton}
                onClick={closePanel}
                aria-label="Close Bolt Concierge"
                className="size-11 shrink-0 rounded-control p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto p-4 text-sm">
              <div className="rounded-xl border border-white/10 bg-[#06213B] p-3.5 text-sm leading-relaxed text-slate-200">
                <div className="mb-1 flex items-center gap-2">
                  <Badge tone="cyan">Transparent Rules Mode</Badge>
                </div>
                Bolt connects <strong>CONNECT (EVOALLIANCE)</strong>,{" "}
                <strong>COMPETE (EVOGOVCON)</strong>,{" "}
                <strong>EVOLVE (EVOBRAND AI)</strong>, and{" "}
                <strong>EXECUTE (EVOCORE)</strong>. Select a strategic objective below or open your{" "}
                <Link href="/portal/bolt" onClick={() => setIsOpen(false)} className="font-semibold text-[#22C8E5] underline">
                  authenticated Hub Concierge
                </Link>{" "}
                for profile-matched guidance.
              </div>

              {!activeScenario ? (
                <div className="flex flex-col gap-2">
                  <div className="text-label font-bold uppercase tracking-wider text-slate-400">
                    Explore Strategic Scenarios
                  </div>
                  {GUIDED_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setActiveScenario(sc)}
                      className="rounded-xl border border-white/12 bg-white/[0.03] p-3 text-left text-sm font-medium text-white transition-colors hover:border-[#22C8E5]/60 hover:bg-[#003258]/50"
                    >
                      “{sc.prompt}”
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="rounded-xl border border-[#22C8E5]/30 bg-[#22C8E5]/10 p-3 text-sm font-medium text-white">
                    “{activeScenario.prompt}”
                  </div>
                  <p className="text-sm text-slate-300">{activeScenario.summary}</p>
                  {activeScenario.pillars.map((p, idx) => (
                    <div
                      key={`${p.pillar}-${idx}`}
                      className="rounded-xl border border-white/10 bg-[#06213B]/90 p-3.5"
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#22C8E5]">
                          {p.pillar} · {p.division}
                        </span>
                      </div>
                      <p className="mb-2.5 text-sm leading-relaxed text-slate-200">
                        {p.recommendation}
                      </p>
                      {p.external ? (
                        <a
                          href={p.actionHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm font-semibold text-[#22C8E5] hover:underline"
                        >
                          {p.actionLabel} ↗
                        </a>
                      ) : (
                        <Link
                          href={p.actionHref}
                          onClick={() => setIsOpen(false)}
                          className="inline-flex items-center gap-1 text-sm font-semibold text-[#22C8E5] hover:underline"
                        >
                          {p.actionLabel} →
                        </Link>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setActiveScenario(null)}
                    className="self-start text-sm font-semibold text-slate-300 hover:text-white"
                  >
                    ← View all scenarios
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          ref={trigger}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls="bolt-concierge-panel"
          aria-label={isOpen ? "Close Bolt Concierge" : "Open Bolt Business Concierge"}
          className="flex items-center gap-2 rounded-full border border-[#22C8E5]/50 bg-[#003258] px-4 py-3 text-sm font-bold text-white shadow-[0_12px_28px_rgba(0,0,0,0.5)] transition-colors hover:bg-[#063E6E]"
        >
          <span className="text-sm text-[#22C8E5]" aria-hidden="true">
            ⚡
          </span>
          <span>{isOpen ? "Close Bolt" : "Ask Bolt"}</span>
        </button>
      </div>
    </aside>
  );
}
