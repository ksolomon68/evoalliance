"use client";

import { useActionState } from "react";
import {
  submitReadinessAssessment,
  updateEcosystemConsents,
  type FormState,
} from "@/app/actions/readiness-and-ecosystem";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function ReadinessAssessmentSuite({
  consents,
}: {
  consents: Record<string, boolean>;
}) {
  const [rState, rAction, rPending] = useActionState<FormState, FormData>(
    submitReadinessAssessment,
    undefined
  );
  const [cState, cAction, cPending] = useActionState<FormState, FormData>(
    updateEcosystemConsents,
    undefined
  );

  const selectCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          Run a Structured Readiness Diagnostic
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Assess your organization&apos;s current maturity to receive tailored action items across EVOALLIANCE, EVOGovCon, EVOBRAND AI, and EVOCore.
        </p>

        <form action={rAction} className="mt-4 flex flex-col gap-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Diagnostic Track
            </label>
            <select name="assessmentType" defaultValue="ai_readiness" className={selectCls}>
              <option value="ai_readiness">AI Governance &amp; Operational Readiness</option>
              <option value="govcon_readiness">Government Contracting &amp; Teaming Readiness</option>
              <option value="business_growth">Strategic Partnership &amp; Growth Readiness</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              1. Strategic Documentation &amp; Policy Clarity
            </label>
            <select name="q1" defaultValue="2" className={selectCls}>
              <option value="1">1 — Ad-hoc / Informal</option>
              <option value="2">2 — Documented in Key Areas</option>
              <option value="3">3 — Standardized &amp; Executive-Governed</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              2. Team Capability &amp; Execution Capacity
            </label>
            <select name="q2" defaultValue="2" className={selectCls}>
              <option value="1">1 — Exploring / Early Learning</option>
              <option value="2">2 — Active Departmental Pilots</option>
              <option value="3">3 — Repeatable Cross-Team Delivery</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              3. Systems, Data &amp; Partner Alignment
            </label>
            <select name="q3" defaultValue="2" className={selectCls}>
              <option value="1">1 — Siloed / Manual Spreadsheets</option>
              <option value="2">2 — Core Systems Connected</option>
              <option value="3">3 — Integrated &amp; Automation-Ready</option>
            </select>
          </div>

          {rState?.success && (
            <p className="text-xs text-emerald-300">
              Readiness diagnostic saved and action plan updated below.
            </p>
          )}

          <Button type="submit" disabled={rPending} size="sm" className="w-fit">
            {rPending ? "Evaluating..." : "Save Readiness Assessment"}
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          EVOBRAND ONE Consent-Based Data Sharing
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          EVOALLIANCE operates independently by default. Explicitly choose which EVOBRAND ONE divisions may access your structured business capabilities for cross-platform recommendations.
        </p>

        <form action={cAction} className="mt-4 flex flex-col gap-3 text-xs text-slate-200">
          <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-obsidian p-3.5">
            <input
              type="checkbox"
              name="consent_bolt"
              defaultChecked={Boolean(consents.bolt)}
              className="mt-0.5 accent-[#22C8E5]"
            />
            <span>
              <strong>BOLT · Unified AI Business Concierge:</strong> Allow Bolt to read your authorized EVOALLIANCE business profile to build personalized roadmaps.
            </span>
          </label>

          <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-obsidian p-3.5">
            <input
              type="checkbox"
              name="consent_evogovcon"
              defaultChecked={Boolean(consents.evogovcon)}
              className="mt-0.5 accent-[#22C8E5]"
            />
            <span>
              <strong>COMPETE · EVOGovCon:</strong> Share NAICS codes, certifications, and teaming interests when EVOGovCon interoperability is active.
            </span>
          </label>

          <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-obsidian p-3.5">
            <input
              type="checkbox"
              name="consent_evobrand_ai"
              defaultChecked={Boolean(consents.evobrand_ai)}
              className="mt-0.5 accent-[#22C8E5]"
            />
            <span>
              <strong>EVOLVE · EVOBRAND AI:</strong> Share AI readiness stage for executive training &amp; governance program matching.
            </span>
          </label>

          <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-obsidian p-3.5">
            <input
              type="checkbox"
              name="consent_evocore"
              defaultChecked={Boolean(consents.evocore)}
              className="mt-0.5 accent-[#22C8E5]"
            />
            <span>
              <strong>EXECUTE · EVOCore:</strong> Share stated technology &amp; automation needs when requesting custom solution scoping.
            </span>
          </label>

          {cState?.success && (
            <p className="text-xs text-emerald-300">
              Ecosystem privacy &amp; consent preferences updated and logged.
            </p>
          )}

          <Button
            type="submit"
            disabled={cPending}
            size="sm"
            variant="outline"
            className="mt-1 w-fit"
          >
            {cPending ? "Saving..." : "Save Consent Preferences"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
