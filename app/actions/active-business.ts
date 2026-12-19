"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser, listLinkedBusinesses, ACTIVE_MEMBER_COOKIE } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/security/audit";

/** Switches the business the signed-in person is acting for. */
export async function switchActiveBusiness(formData: FormData) {
  const user = await requireUser();
  const memberId = String(formData.get("memberId") || "");
  const linked = await listLinkedBusinesses(user.id);
  const target = linked.find((b) => b.memberId === memberId);
  if (!target) {
    // Not linked: refuse silently and keep the current business.
    redirect("/portal?error=not_authorized_for_business");
  }
  const store = await cookies();
  store.set(ACTIVE_MEMBER_COOKIE, target.memberId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  await logAuditEvent({
    actorUserId: user.id,
    actorMemberId: target.memberId,
    action: "session.active_business_switched",
    entityType: "member",
    entityId: target.memberId,
  });
  redirect("/portal");
}
