"use client";

import { useActionState } from "react";
import { createStrategicReferral, type FormState } from "@/app/actions/network";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function ReferralForm({
  peers,
}: {
  peers: { id: string; business_name: string }[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createStrategicReferral,
    undefined
  );

  const inputCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <Card>
      <h2 className="font-display text-lg font-bold text-white">
        Send a Strategic Referral
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        Introduce qualified prospects, teaming roles, or supplier needs directly to a fellow Alliance Member.
      </p>

      <form action={action} className="mt-4 flex flex-col gap-3.5">
        <div className="grid gap-3.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Recipient Alliance Member *
            </label>
            <select name="toMemberId" required className={inputCls}>
              <option value="">Select member...</option>
              {peers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.business_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Referral Type
            </label>
            <select name="referralType" className={inputCls}>
              <option value="client_lead">Qualified Client Lead</option>
              <option value="teaming_partner">Contract Teaming Role</option>
              <option value="supplier_vendor">Supplier / Vendor Requirement</option>
              <option value="ecosystem_handoff">Ecosystem Collaboration</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Prospect Organization *
            </label>
            <input
              name="prospectOrganization"
              required
              placeholder="North Texas Regional Transit"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Referral Context &amp; Next Step *
          </label>
          <textarea
            name="summary"
            rows={2}
            required
            placeholder="Summarize the opportunity, decision timeline, and warm introduction context..."
            className={inputCls}
          />
        </div>

        {state?.error && <p className="text-xs text-rose-400">{state.error}</p>}
        {state?.success && (
          <p className="text-xs text-emerald-300">Strategic Referral sent.</p>
        )}

        <Button type="submit" disabled={pending} size="sm" className="w-fit">
          {pending ? "Sending..." : "Send Strategic Referral"}
        </Button>
      </form>
    </Card>
  );
}
