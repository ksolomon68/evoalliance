"use client";

import { useActionState } from "react";
import { upsertMembershipPlan, type FormState } from "@/app/actions/membership-plans";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function MembershipPlanForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    upsertMembershipPlan,
    undefined
  );

  const inputCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3 py-2 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <Card>
      <h2 className="font-display text-lg font-bold text-white">
        Create or Update Membership Tier
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        Leave pricing fields blank until executive pricing is approved — EVOAlliance never hardcodes unapproved membership fees.
      </p>

      <form action={action} className="mt-4 flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Tier Name *
            </label>
            <input
              name="name"
              required
              placeholder="DFW Founding Business Member"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              URL Slug *
            </label>
            <input
              name="slug"
              required
              placeholder="dfw-founding"
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Tier Classification
            </label>
            <select name="tierCategory" defaultValue="business" className={inputCls}>
              <option value="founding">Founding Membership</option>
              <option value="individual">Individual Membership</option>
              <option value="business">Business Membership</option>
              <option value="corporate">Corporate Membership</option>
              <option value="enterprise">Enterprise Membership</option>
              <option value="strategic_partner">Strategic Partner</option>
              <option value="sponsorship">Sponsorship Package</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Monthly Price ($)
            </label>
            <input
              type="number"
              name="monthlyPrice"
              min="0"
              step="0.01"
              placeholder="Leave blank if TBD"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Annual Price ($)
            </label>
            <input
              type="number"
              name="annualPrice"
              min="0"
              step="0.01"
              placeholder="Leave blank if TBD"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Promotional Price ($)
            </label>
            <input
              type="number"
              name="promotionalPrice"
              min="0"
              step="0.01"
              placeholder="Optional"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Included Representative Seats
            </label>
            <input
              type="number"
              name="includedSeats"
              min="1"
              defaultValue="2"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Member Advantages &amp; Entitlement Summary
          </label>
          <textarea
            name="description"
            rows={2}
            placeholder="Describe included benefits, matchmaking access, and roundtable eligibility..."
            className={inputCls}
          />
        </div>

        <div className="flex flex-wrap gap-5 text-xs text-slate-200">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="isFounding" className="accent-[#22C8E5]" />
            <span>Founding Cohort Designation</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="isPublic"
              defaultChecked
              className="accent-[#22C8E5]"
            />
            <span>Display on Public Membership Page</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked
              className="accent-[#22C8E5]"
            />
            <span>Active for Enrollment</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="postOpportunities"
              defaultChecked
              className="accent-[#22C8E5]"
            />
            <span>Can Publish Opportunities</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="strategicIntros"
              className="accent-[#22C8E5]"
            />
            <span>Leadership Strategic Introductions</span>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="privateEvents" className="accent-[#22C8E5]" />
            <span>Private Roundtable Access</span>
          </label>
        </div>

        {state?.error && <p className="text-xs text-rose-400">{state.error}</p>}
        {state?.success && (
          <p className="text-xs text-emerald-300">
            Membership tier configuration saved.
          </p>
        )}

        <Button type="submit" disabled={pending} size="sm" className="w-fit">
          {pending ? "Saving..." : "Save Membership Tier"}
        </Button>
      </form>
    </Card>
  );
}
