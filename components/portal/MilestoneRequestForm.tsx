"use client";

import { useActionState } from "react";
import { submitMilestoneRequest, type FormState } from "@/app/actions/parity-features";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function MilestoneRequestForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    submitMilestoneRequest,
    undefined
  );

  const inputCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <Card>
      <h2 className="font-display text-lg font-bold text-white">
        Request a Ribbon Cutting or Milestone Showcase
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        Coordinate grand openings, office expansions, anniversaries, or executive showcases with EVOALLIANCE leadership and DFW peers.
      </p>

      <form action={action} className="mt-4 flex flex-col gap-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Milestone Type
            </label>
            <select name="milestoneType" defaultValue="ribbon_cutting" className={inputCls}>
              <option value="ribbon_cutting">Ribbon Cutting Ceremony</option>
              <option value="grand_opening">Grand Opening</option>
              <option value="expansion">Facility / Market Expansion</option>
              <option value="anniversary">Company Anniversary</option>
              <option value="business_showcase">Executive Business Showcase</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Event Title *
            </label>
            <input
              name="title"
              required
              placeholder="DFW Headquarters Ribbon Cutting"
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Preferred Date *
            </label>
            <input type="date" name="preferredDate" required className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Venue / Address *
            </label>
            <input
              name="location"
              required
              placeholder="Dallas-Fort Worth, TX"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Expected Guests
            </label>
            <input
              type="number"
              name="expectedGuests"
              min="1"
              defaultValue="35"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Press, Photography &amp; Logistics Notes
          </label>
          <textarea
            name="notes"
            rows={2}
            placeholder="Share VIP speakers, media notes, or hospitality details..."
            className={inputCls}
          />
        </div>

        {state?.error && <p className="text-xs text-rose-400">{state.error}</p>}
        {state?.success && (
          <p className="text-xs text-emerald-300">
            Milestone request submitted to Alliance Operations.
          </p>
        )}

        <Button type="submit" disabled={pending} size="sm" className="w-fit">
          {pending ? "Submitting..." : "Submit Milestone Request"}
        </Button>
      </form>
    </Card>
  );
}
