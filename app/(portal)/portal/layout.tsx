import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { PortalShell } from "@/components/portal/PortalSidebar";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const member = await requireMember({ allowUnpaid: true });
  const h = await headers();
  const pathname = h.get("x-evo-pathname") || "";

  const paymentRequired = !member.isOrgAdmin && member.status !== "active";

  if (
    paymentRequired &&
    pathname &&
    pathname !== "/portal/dues" &&
    !pathname.startsWith("/portal/dues/")
  ) {
    redirect("/portal/dues?required=1");
  }

  return (
    <PortalShell
      orgName={member.orgName}
      businessName={member.businessName}
      memberStatus={member.isOrgAdmin ? "active" : member.status}
      isOrgAdmin={member.isOrgAdmin}
      activeMemberId={member.id}
      linkedBusinesses={member.linkedBusinesses.map((b) => ({
        memberId: b.memberId,
        businessName: b.businessName,
      }))}
    >
      {children}
    </PortalShell>
  );
}
