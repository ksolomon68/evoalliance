import { getCurrentOrg } from "@/lib/auth/session";
import { queryOne } from "@/lib/db/mysql";
import { OrganizationForm } from "@/components/settings/OrganizationForm";

export default async function OrganizationSettingsPage() {
  const org = await getCurrentOrg();

  const fullOrg = org?.id
    ? await queryOne<{
        name: string;
        slug: string;
        primary_color: string | null;
      }>(
        "SELECT name, slug, primary_color FROM organizations WHERE id = ? LIMIT 1",
        [org.id]
      )
    : null;

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-white">
        Alliance Configuration
      </h1>
      <p className="mt-1 mb-6 text-sm text-slate-300">
        Public Business Network routes:{" "}
        <code className="font-mono text-[#22C8E5]">/network</code> and{" "}
        <code className="font-mono text-[#22C8E5]">/c/{fullOrg?.slug}</code>.
      </p>
      <OrganizationForm
        defaultName={fullOrg?.name ?? "EVOALLIANCE"}
        defaultColor={fullOrg?.primary_color ?? "#003258"}
        defaultRegion={org?.marketRegion ?? "Dallas-Fort Worth, TX"}
        defaultAdvocacyEnabled={org?.advocacyEnabled ?? true}
        canEdit={org?.role === "owner" || org?.role === "admin"}
      />
    </div>
  );
}
