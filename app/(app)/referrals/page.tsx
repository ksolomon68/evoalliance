import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default async function AdminReferralsOversightPage() {
  const org = await requireOrg();

  const { rows } = await safeQuery<{
    id: string;
    prospect_organization: string;
    referral_type: string;
    status: string;
    self_reported_value: number | null;
    created_at: string | Date;
    from_name: string;
    to_name: string;
  }>(
    `SELECT r.id, r.prospect_organization, r.referral_type, r.status, r.self_reported_value, r.created_at,
            m1.business_name as from_name, m2.business_name as to_name
     FROM referrals r
     INNER JOIN members m1 ON m1.id = r.from_member_id
     INNER JOIN members m2 ON m2.id = r.to_member_id
     WHERE r.org_id = ?
     ORDER BY r.created_at DESC
     LIMIT 100`,
    [org.id]
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Strategic Referral Activity
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Verified referral exchanges across {org.name}. Monetary outcomes entered by members are explicitly labeled as self-reported.
        </p>
      </div>

      <Card>
        <div className="divide-y divide-white/10">
          {rows.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm"
            >
              <div>
                <div className="font-semibold text-white">
                  {r.from_name} <span className="text-[#22C8E5]">→</span> {r.to_name}
                </div>
                <div className="text-xs text-slate-400">
                  Prospect: {r.prospect_organization} · {r.referral_type.replace(/_/g, " ")}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {r.self_reported_value != null && (
                  <Badge tone="amber">
                    Self-Reported: ${Number(r.self_reported_value).toLocaleString()}
                  </Badge>
                )}
                <Badge tone="cyan">{r.status.toUpperCase()}</Badge>
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <p className="py-6 text-xs text-slate-400">
              No Strategic Referrals recorded yet.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
