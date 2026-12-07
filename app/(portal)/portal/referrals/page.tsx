import { requireMember } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { updateReferralStatus } from "@/app/actions/network";
import { ReferralForm } from "@/components/portal/ReferralForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export default async function PortalReferralsPage() {
  const member = await requireMember();

  const [{ rows: peers }, { rows: inbound }, { rows: outbound }] = await Promise.all([
    safeQuery<{ id: string; business_name: string }>(
      "SELECT id, business_name FROM members WHERE org_id = ? AND status = 'active' AND id != ? ORDER BY business_name ASC",
      [member.orgId, member.id]
    ),
    safeQuery<{
      id: string;
      prospect_organization: string;
      referral_type: string;
      summary: string;
      status: string;
      self_reported_value: number | null;
      from_name: string;
    }>(
      `SELECT r.id, r.prospect_organization, r.referral_type, r.summary, r.status, r.self_reported_value,
              m.business_name as from_name
       FROM referrals r
       INNER JOIN members m ON m.id = r.from_member_id
       WHERE r.org_id = ? AND r.to_member_id = ?
       ORDER BY r.created_at DESC`,
      [member.orgId, member.id]
    ),
    safeQuery<{
      id: string;
      prospect_organization: string;
      referral_type: string;
      status: string;
      to_name: string;
    }>(
      `SELECT r.id, r.prospect_organization, r.referral_type, r.status, m.business_name as to_name
       FROM referrals r
       INNER JOIN members m ON m.id = r.to_member_id
       WHERE r.org_id = ? AND r.from_member_id = ?
       ORDER BY r.created_at DESC`,
      [member.orgId, member.id]
    ),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Strategic Referrals
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Exchange high-trust client leads, teaming opportunities, and supplier introductions across EVOALLIANCE.
        </p>
      </div>

      <ReferralForm peers={peers} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-display text-lg font-bold text-white">
            Inbound Referrals Received ({inbound.length})
          </h2>
          <div className="mt-4 flex flex-col gap-3">
            {inbound.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-white/10 bg-obsidian p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">
                    {r.prospect_organization}
                  </span>
                  <Badge tone="cyan">{r.status.toUpperCase()}</Badge>
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  Referred by {r.from_name} · {r.referral_type.replace(/_/g, " ")}
                </div>
                <p className="mt-2 text-xs text-slate-300">{r.summary}</p>

                <form
                  action={updateReferralStatus.bind(null, r.id)}
                  className="mt-3 flex flex-wrap items-center gap-2"
                >
                  <select
                    name="status"
                    defaultValue={r.status}
                    className="rounded-lg border border-card-border bg-[#06213B] px-2.5 py-1 text-xs text-white"
                  >
                    <option value="sent">Sent</option>
                    <option value="accepted">Accepted</option>
                    <option value="in_progress">In Discussion</option>
                    <option value="closed_won">Closed Won</option>
                    <option value="closed_no_fit">No Fit</option>
                  </select>
                  <input
                    type="number"
                    name="selfReportedValue"
                    min="0"
                    step="100"
                    defaultValue={r.self_reported_value ?? ""}
                    placeholder="Self-reported $ value (optional)"
                    className="w-48 rounded-lg border border-card-border bg-[#06213B] px-2.5 py-1 text-xs text-white"
                  />
                  <Button type="submit" size="sm" variant="outline">
                    Update
                  </Button>
                </form>
              </div>
            ))}
            {inbound.length === 0 && (
              <p className="text-xs text-slate-400">No inbound referrals yet.</p>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="font-display text-lg font-bold text-white">
            Outbound Referrals Sent ({outbound.length})
          </h2>
          <div className="mt-4 flex flex-col gap-3">
            {outbound.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-obsidian p-4 text-xs"
              >
                <div>
                  <div className="font-semibold text-white">
                    {r.prospect_organization}
                  </div>
                  <div className="text-slate-400">Sent to {r.to_name}</div>
                </div>
                <Badge tone="muted">{r.status.toUpperCase()}</Badge>
              </div>
            ))}
            {outbound.length === 0 && (
              <p className="text-xs text-slate-400">No outbound referrals sent yet.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
