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

  if (
    member.status !== "active" &&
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
      memberStatus={member.status}
    >
      {children}
    </PortalShell>
  );
}
