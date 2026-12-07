"use client";
import { useActionState } from "react";
import { approveFoundingMember, type MemberBillingState } from "@/app/actions/member-billing";
import { Button } from "@/components/ui/Button";
export function FoundingApprovalButton({ memberId }: { memberId: string }) {
  const [state, action, pending] = useActionState<MemberBillingState, FormData>(approveFoundingMember, undefined);
  return <form action={action}><input type="hidden" name="memberId" value={memberId} /><Button type="submit" size="sm" disabled={pending}>{pending ? "Approving…" : "Approve founding offer"}</Button>{state?.error && <p role="alert" className="mt-2 text-xs text-rose-300">{state.error}</p>}</form>;
}
