import { requireOrg, requireUser } from "@/lib/auth/session";
import { Sidebar } from "@/components/app-shell/Sidebar";
import { TopBar } from "@/components/app-shell/TopBar";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const org = await requireOrg();

  return (
    <div className="flex min-h-screen bg-obsidian text-white">
      <Sidebar
        orgName={org.name}
        marketRegion={org.marketRegion}
        advocacyEnabled={org.advocacyEnabled}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          role={org.role}
          marketRegion={org.marketRegion}
          userEmail={user.email}
        />
        <main className="flex-1 p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}
