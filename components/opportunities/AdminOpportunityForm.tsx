"use client";

import { useActionState } from "react";
import {
  createAdminOpportunity,
  type FormState,
} from "@/app/actions/opportunities";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function AdminOpportunityForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createAdminOpportunity,
    undefined
  );

  const inputCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <Card>
      <h2 className="font-display text-lg font-bold text-white">
        Publish Curated Opportunity
      </h2>
      <form action={action} className="mt-4 flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Source Attribution
            </label>
            <select name="sourceType" defaultValue="alliance" className={inputCls}>
              <option value="alliance">EVOALLIANCE Curated</option>
              <option value="evogovcon">EVOGOVCON Sourced</option>
              <option value="partner">Strategic Partner Sourced</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Category
            </label>
            <select name="category" defaultValue="gov_contract" className={inputCls}>
              <option value="strategic_partnership">Strategic Partnership</option>
              <option value="gov_contract">Government Contract</option>
              <option value="commercial_contract">Commercial Contract</option>
              <option value="subcontracting">Subcontracting</option>
              <option value="supplier_opportunity">Supplier Opportunity</option>
              <option value="rfp">Request for Proposals (RFP)</option>
              <option value="rfq">Request for Qualifications (RFQ)</option>
              <option value="joint_venture">Joint Venture</option>
              <option value="workforce">Workforce Opportunity</option>
              <option value="sponsorship">Sponsorship</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Location / Scope
            </label>
            <input
              name="location"
              defaultValue="Dallas-Fort Worth, TX"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Title *
          </label>
          <input name="title" required className={inputCls} />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Summary *
          </label>
          <textarea name="summary" rows={3} required className={inputCls} />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              NAICS Codes
            </label>
            <input
              name="naicsCodes"
              placeholder="236220, 541512"
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              External Solicitation URL
            </label>
            <input
              name="externalUrl"
              placeholder="https://evogovcon.com/..."
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Expiration Date
            </label>
            <input type="date" name="expiresAt" className={inputCls} />
          </div>
        </div>

        {state?.error && <p className="text-xs text-rose-400">{state.error}</p>}

        <Button type="submit" disabled={pending} size="sm" className="w-fit">
          {pending ? "Publishing..." : "Publish Approved Opportunity"}
        </Button>
      </form>
    </Card>
  );
}
