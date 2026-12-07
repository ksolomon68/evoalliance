import { requireMember } from "@/lib/auth/session";
import { PortalShell } from "@/components/portal/PortalSidebar";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const member = await requireMember();

  return (
    <PortalShell orgName={member.orgName} businessName={member.businessName}>
      {children}
    </PortalShell>
  );
}
