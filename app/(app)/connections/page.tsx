import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default async function AdminConnectionsOversightPage() {
  const org = await requireOrg();

  const { rows } = await safeQuery<{
    id: string;
    connection_type: string;
    status: string;
    created_at: string | Date;
    requester_name: string;
    recipient_name: string;
  }>(
    `SELECT bc.id, bc.connection_type, bc.status, bc.created_at,
            m1.business_name as requester_name, m2.business_name as recipient_name
     FROM business_connections bc
     INNER JOIN members m1 ON m1.id = bc.requester_member_id
     INNER JOIN members m2 ON m2.id = bc.recipient_member_id
     WHERE bc.org_id = ?
     ORDER BY bc.created_at DESC
     LIMIT 100`,
    [org.id]
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Matchmaking &amp; Connection Activity
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Verified connection requests, strategic introductions, and partnership links across {org.name}.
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
                <span className="font-semibold text-white">{r.requester_name}</span>
                <span className="mx-2 text-[#22C8E5]">→</span>
                <span className="font-semibold text-white">{r.recipient_name}</span>
                <div className="text-xs text-slate-400">
                  {new Date(r.created_at).toLocaleDateString()} ·{" "}
                  {r.connection_type.replace(/_/g, " ")}
                </div>
              </div>
              <Badge
                tone={
                  r.status === "accepted"
                    ? "green"
                    : r.status === "pending"
                      ? "amber"
                      : "muted"
                }
              >
                {r.status.toUpperCase()}
              </Badge>
            </div>
          ))}
          {rows.length === 0 && (
            <p className="py-6 text-xs text-slate-400">
              No member-to-member connection activity recorded yet.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
