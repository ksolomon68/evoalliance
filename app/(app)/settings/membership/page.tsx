import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { MembershipPlanForm } from "@/components/settings/MembershipPlanForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { MembershipPlanRow } from "@/lib/types/database.types";
import { FoundingApprovalButton } from "@/components/settings/FoundingApprovalButton";

export default async function AdminMembershipSettingsPage() {
  const org = await requireOrg();
  const { rows: applicants, dbAvailable: billingReady } = await safeQuery<{
    id: string; business_name: string; founding_approved: number | null; founding_redeemed: number | null;
  }>(`SELECT m.id, m.business_name, b.founding_approved, b.founding_redeemed
      FROM members m LEFT JOIN member_billing b ON b.member_id = m.id
      WHERE m.org_id = ? AND m.is_founding = 1 AND m.status <> 'archived'
      ORDER BY m.created_at ASC`, [org.id]);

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
          Manage member plan records and founding approvals. Public launch pricing and Stripe checkout use the approved membership catalog; keep these records aligned with that catalog.
        </p>
      </div>

      <MembershipPlanForm />

      <Card>
        <h2 className="text-xl font-semibold">Founding membership approvals</h2>
        <p className="mt-2 text-sm text-slate-300">Approve up to 25 businesses for the $790 first year of annual Growth Alliance. Applying or checking the founding-interest box does not grant the discount. Stripe also enforces the coupon redemption limit.</p>
        {!billingReady && <p className="mt-4 text-sm text-amber-200">Apply the member billing database migration to enable approvals.</p>}
        {billingReady && !applicants.length && <p className="mt-4 text-sm text-slate-400">No founding applicants yet.</p>}
        <ul className="mt-5 space-y-4">{applicants.map(member => <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4"><span>{member.business_name}</span>{member.founding_redeemed ? <Badge tone="cyan">Redeemed</Badge> : member.founding_approved ? <Badge tone="cyan">Approved</Badge> : ["owner", "admin"].includes(org.role) ? <FoundingApprovalButton memberId={member.id} /> : <Badge tone="muted">Awaiting administrator approval</Badge>}</li>)}</ul>
      </Card>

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
