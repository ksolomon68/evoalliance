"use client";

import { useActionState, useState } from "react";
import { startMemberCheckout, openMemberBillingPortal, type MemberBillingState } from "@/app/actions/member-billing";
import { MEMBERSHIP_LEVELS } from "@/lib/membership-catalog";
import { Button } from "@/components/ui/Button";

type Props = {
  defaultPlan: string; canManage: boolean; available: boolean; hasCustomer: boolean;
  status: string | null; foundingSpotsRemaining: number; foundingRedeemed: boolean;
  cancelAtPeriodEnd: boolean; periodEnd: string | null;
};
export function MemberBillingPanel(props: Props) {
  const [plan, setPlan] = useState(props.defaultPlan);
  const [interval, setInterval] = useState("annual");
  const [state, action, pending] = useActionState<MemberBillingState, FormData>(startMemberCheckout, undefined);
  const [portalState, portalAction, portalPending] = useActionState<MemberBillingState, FormData>(openMemberBillingPortal, undefined);
  const founding = plan === "founding-alliance";
  const foundingSoldOut = founding && props.foundingSpotsRemaining <= 0;
  const selected = MEMBERSHIP_LEVELS.find(p => p.slug === plan) ?? MEMBERSHIP_LEVELS[1];
  const ongoing = !!props.status && !["canceled", "incomplete_expired"].includes(props.status);
  return (
    <div className="rounded-2xl border border-[#22C8E5]/30 bg-[#06213B] p-6">
      <h2 className="text-xl font-semibold">Membership subscription</h2>
      <p className="mt-2 text-sm text-slate-300">Choose your membership and complete payment securely with Stripe. Your membership activates after payment is confirmed.</p>
      {props.status && <p className="mt-3 text-sm text-[#56DAF0]">Subscription: {props.status.replaceAll("_", " ")}{props.periodEnd ? ` · ${props.cancelAtPeriodEnd ? "Ends" : "Current period ends"} ${props.periodEnd}` : ""}</p>}
      {!props.available && <p role="status" className="mt-4 text-sm text-amber-200">Online membership payments are not available yet. Contact us to complete enrollment.</p>}
      {!props.canManage ? <p className="mt-4 text-sm text-slate-300">Your primary or billing representative can manage this membership.</p> : <>
        {!ongoing && <form action={action} className="mt-6 space-y-4">
          <div><label htmlFor="membership-plan" className="mb-2 block text-sm font-medium">Membership level</label>
            <select id="membership-plan" name="plan" value={plan} onChange={e => { setPlan(e.target.value); if (e.target.value === "founding-alliance") setInterval("annual"); }} className="w-full rounded-lg border border-white/20 bg-[#031120] p-3">
              {MEMBERSHIP_LEVELS.map(p => <option key={p.slug} value={p.slug}>{p.name}</option>)}
              {!props.foundingRedeemed && props.foundingSpotsRemaining > 0 && (
                <option value="founding-alliance">
                  Founding Membership · $790 first year ({props.foundingSpotsRemaining} of 25 spots left)
                </option>
              )}
            </select>
          </div>
          <div><label htmlFor="membership-interval" className="mb-2 block text-sm font-medium">Billing frequency</label>
            <select id="membership-interval" name="interval" value={interval} onChange={e => setInterval(e.target.value)} className="w-full rounded-lg border border-white/20 bg-[#031120] p-3">
              <option value="annual">Annual · two months saved</option>
              {!founding && <option value="monthly">Monthly</option>}
            </select>
          </div>
          <p className="text-sm text-slate-200">{founding ? "$790 for the first year, then $990/year until canceled." : `$${(interval === "annual" ? selected.annual : selected.monthly).toLocaleString("en-US")} per ${interval === "annual" ? "year" : "month"}, renewing until canceled.`}</p>
          {foundingSoldOut && <p className="text-sm text-amber-200">All 25 Founding Membership spots have been claimed. Please select a standard membership plan above.</p>}
          {state?.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}
          <Button type="submit" disabled={pending || !props.available || foundingSoldOut}>{pending ? "Opening Stripe…" : "Continue to secure checkout"}</Button>
        </form>}
        {props.hasCustomer && <form action={portalAction} className="mt-5 border-t border-white/10 pt-5">
          <Button type="submit" variant="outline" disabled={portalPending || !props.available}>{portalPending ? "Opening billing…" : "Manage billing & receipts"}</Button>
          <p className="mt-2 text-xs text-slate-400">Update your payment method, view Stripe invoices, or cancel renewal.</p>
          {portalState?.error && <p role="alert" className="mt-3 text-sm text-rose-300">{portalState.error}</p>}
        </form>}
      </>}
    </div>
  );
}
