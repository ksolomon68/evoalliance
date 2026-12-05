import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { MembershipPlanForm } from "@/components/settings/MembershipPlanForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { MembershipPlanRow } from "@/lib/types/database.types";

export default async function AdminMembershipSettingsPage() {
  const org = await requireOrg();

  const { rows: plans } = await safeQuery<MembershipPlanRow>(
    "SELECT * FROM membership_plans WHERE org_id = ? ORDER BY sort_order ASC, name ASC",
    [org.id]
  );

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Configurable Membership Architecture
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Configure Founding, Individual, Business, Corporate, Enterprise, Strategic Partner, and Sponsorship offerings dynamically without code changes.
        </p>
      </div>

      <MembershipPlanForm />

      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((p) => (
          <Card key={p.id}>
            <div className="flex items-center justify-between gap-2">
              <Badge tone={p.is_founding ? "cyan" : "muted"}>
                {p.tier_category.replace(/_/g, " ").toUpperCase()}
              </Badge>
              <span className="font-mono text-xs text-slate-400">/{p.slug}</span>
            </div>
            <h3 className="mt-3 font-display text-lg font-bold text-white">
              {p.name}
            </h3>
            <div className="mt-2 font-mono text-xs text-[#22C8E5]">
              {p.annual_price != null
                ? `$${Number(p.annual_price).toLocaleString()}/yr`
                : "Annual: Unpriced (Pending Approval)"}{" "}
              ·{" "}
              {p.monthly_price != null
                ? `$${Number(p.monthly_price).toLocaleString()}/mo`
                : "Monthly: Unpriced"}
            </div>
            <div className="mt-2 text-xs text-slate-400">
              Seats: {p.included_seats} · Public: {p.is_public ? "Yes" : "No"} · Active:{" "}
              {p.is_active ? "Yes" : "No"}
            </div>
          </Card>
        ))}
        {plans.length === 0 && (
          <Card className="col-span-full border-dashed border-white/20 py-8 text-center text-xs text-slate-400">
            No custom membership tiers saved in database yet. Use the form above to add configurable tiers.
          </Card>
        )}
      </div>
    </div>
  );
}
