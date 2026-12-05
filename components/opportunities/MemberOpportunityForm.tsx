"use client";

import { useActionState } from "react";
import {
  submitMemberOpportunity,
  type FormState,
} from "@/app/actions/opportunities";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

const CATEGORY_OPTIONS = [
  { value: "strategic_partnership", label: "Strategic Partnership" },
  { value: "gov_contract", label: "Government Contract" },
  { value: "commercial_contract", label: "Commercial Contract" },
  { value: "subcontracting", label: "Subcontracting Opportunity" },
  { value: "supplier_opportunity", label: "Supplier / Vendor Opportunity" },
  { value: "rfp", label: "Request for Proposals (RFP)" },
  { value: "rfq", label: "Request for Qualifications (RFQ)" },
  { value: "business_referral", label: "Strategic Business Referral" },
  { value: "joint_venture", label: "Joint Venture" },
  { value: "collaboration", label: "Collaboration Opportunity" },
  { value: "workforce", label: "Workforce / Executive Talent" },
  { value: "sponsorship", label: "Sponsorship Opportunity" },
];

export function MemberOpportunityForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    submitMemberOpportunity,
    undefined
  );

  const inputCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <Card>
      <h2 className="font-display text-lg font-bold text-white">
        Submit a Business Opportunity
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        Member-submitted opportunities undergo Alliance Administrator review before appearing in the Opportunity Center.
      </p>

      <form action={action} className="mt-4 flex flex-col gap-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Opportunity Category *
            </label>
            <select name="category" className={inputCls}>
              {CATEGORY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Title *
            </label>
            <input
              name="title"
              required
              placeholder="Seeking Texas HUB Mechanical Subcontractor — DFW Municipal Build"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Scope &amp; Summary *
          </label>
          <textarea
            name="summary"
            rows={3}
            required
            placeholder="Describe project scope, deliverables, timeline, and ideal respondent qualifications..."
            className={inputCls}
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              NAICS Codes (optional)
            </label>
            <input
              name="naicsCodes"
              placeholder="238220, 541330"
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Location / Market
            </label>
            <input
              name="location"
              defaultValue="Dallas-Fort Worth, TX"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Response Deadline
            </label>
            <input type="date" name="expiresAt" className={inputCls} />
          </div>
        </div>

        {state?.error && <p className="text-xs text-rose-400">{state.error}</p>}
        {state?.success && (
          <p className="text-xs text-emerald-300">
            Opportunity submitted to Alliance Moderation Queue.
          </p>
        )}

        <Button type="submit" disabled={pending} size="sm" className="w-fit">
          {pending ? "Submitting..." : "Submit Opportunity for Review"}
        </Button>
      </form>
    </Card>
  );
}
